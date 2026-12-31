import "server-only";
import { getMcpRedis } from "./redis";
import { McpRateLimitError } from "./errors";

/**
 * Rate-limit del MCP por usuario (actor del token), con Redis.
 *
 * - Ventana deslizante por minuto, con límites distintos para lectura y
 *   escritura (sorted set por timestamp).
 * - Tope diario de escrituras (contador con expiración a medianoche UTC).
 *
 * `fail-open`: si Redis no responde, NO bloqueamos la herramienta (la
 * disponibilidad del producto pesa más que un límite best-effort). Los errores
 * de Redis se loguean en redis.ts.
 *
 * Se rastrea por `userId` (actor estable) en vez de por token: el token rota en
 * cada refresh, así que limitar por token sería trivialmente evitable.
 */

const WINDOW_SEC = 60;

function num(env: string | undefined, fallback: number): number {
  const n = Number(env);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

const READ_PER_MIN = num(process.env.MCP_RL_READ_PER_MIN, 60);
const WRITE_PER_MIN = num(process.env.MCP_RL_WRITE_PER_MIN, 20);
const DAILY_WRITE_CAP = num(process.env.MCP_DAILY_WRITE_CAP, 50);

export type ToolKind = "read" | "write";

/** Segundos hasta el próximo reset diario (medianoche UTC). */
function secondsUntilUtcMidnight(now: number): number {
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now) / 1000));
}

function utcDayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10); // YYYY-MM-DD
}

/**
 * Verifica (y consume) el cupo de rate-limit para una llamada. Lanza
 * `McpRateLimitError` si se excede el límite por minuto o el tope diario.
 */
export async function enforceRateLimit(userId: string, kind: ToolKind): Promise<void> {
  const redis = getMcpRedis();
  const now = Date.now();
  const perMin = kind === "write" ? WRITE_PER_MIN : READ_PER_MIN;
  const windowKey = `mcp:rl:${userId}:${kind}`;

  try {
    // ── Ventana deslizante (sorted set) ──────────────────────────────────
    const windowStart = now - WINDOW_SEC * 1000;
    const member = `${now}-${Math.random().toString(36).slice(2, 8)}`;
    const pipe = redis.pipeline();
    pipe.zremrangebyscore(windowKey, 0, windowStart); // descartar fuera de ventana
    pipe.zadd(windowKey, now, member); // registrar esta llamada
    pipe.zcard(windowKey); // contar en ventana
    pipe.expire(windowKey, WINDOW_SEC + 1);
    const res = await pipe.exec();
    const count = (res?.[2]?.[1] as number | undefined) ?? 0;

    if (count > perMin) {
      // Revertir el registro de esta llamada para no penalizar el siguiente conteo.
      await redis.zrem(windowKey, member);
      throw new McpRateLimitError(
        "RATE_LIMITED",
        `Límite de ${perMin} llamadas/minuto (${kind}) alcanzado.`,
        WINDOW_SEC,
      );
    }

    // ── Tope diario de escrituras ────────────────────────────────────────
    if (kind === "write") {
      const capKey = `mcp:wcap:${userId}:${utcDayKey(now)}`;
      const used = await redis.incr(capKey);
      if (used === 1) {
        await redis.expire(capKey, secondsUntilUtcMidnight(now));
      }
      if (used > DAILY_WRITE_CAP) {
        // No revertir: queremos que siga bloqueado el resto del día.
        throw new McpRateLimitError(
          "DAILY_WRITE_CAP",
          `Tope diario de ${DAILY_WRITE_CAP} escrituras alcanzado.`,
          secondsUntilUtcMidnight(now),
        );
      }
    }
  } catch (err) {
    if (err instanceof McpRateLimitError) throw err;
    // Redis caído u otro fallo → fail-open (no bloquear la herramienta).
    console.error("[mcp] rate-limit fail-open:", err instanceof Error ? err.message : err);
  }
}
