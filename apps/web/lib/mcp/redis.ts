import "server-only";
import Redis from "ioredis";

/**
 * Cliente Redis singleton para el MCP (rate-limit y tope diario de writes).
 * Mismo patrón que `lib/queues/reminders.ts`. Se reusa la conexión entre
 * llamadas para no abrir un socket por request.
 */
let _client: Redis | null = null;

export function getMcpRedis(): Redis {
  if (!_client) {
    _client = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", {
      maxRetriesPerRequest: 2,
      // No tumbar la tool si Redis está caído: el rate-limit hace fail-open
      // (ver rate-limit.ts), así que no necesitamos reintentos agresivos.
      enableOfflineQueue: false,
      lazyConnect: false,
    });
    _client.on("error", (err) => {
      console.error("[mcp] redis error:", err.message);
    });
  }
  return _client;
}
