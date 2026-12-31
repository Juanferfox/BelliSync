import "server-only";

/**
 * Log estructurado por llamada al MCP. Emite una línea JSON a stdout, que
 * Coolify/Docker recogen. Deliberadamente SIN PII: solo ids, herramienta,
 * latencia y resultado. No registra nombres, teléfonos ni payloads de cliente.
 *
 * Es un logger mínimo a propósito (cero dependencias). Si más adelante se quiere
 * `pino` con transports/sampling, basta reemplazar `emit` aquí.
 */

export interface McpLogFields {
  userId: string;
  tenantId: string;
  tool: string;
  kind: "read" | "write";
  ms: number;
  result: "ok" | "error";
  /** Código de error estable (solo cuando result="error"). */
  code?: string;
}

function emit(level: "info" | "warn", fields: McpLogFields): void {
  const line = JSON.stringify({
    level,
    msg: "mcp_call",
    ts: new Date().toISOString(),
    ...fields,
  });
  if (level === "warn") console.warn(line);
  else console.log(line);
}

export function logMcpCall(fields: McpLogFields): void {
  emit(fields.result === "error" ? "warn" : "info", fields);
}
