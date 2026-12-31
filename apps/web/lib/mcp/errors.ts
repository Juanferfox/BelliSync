import { McpContextError } from "./context";

/**
 * Errores accionables del MCP: cada uno lleva un `code` estable y un mensaje en
 * español que guía al modelo (y al usuario) sobre qué hacer. `formatMcpError`
 * los normaliza a `[CODE] mensaje` para que el cliente (ChatGPT/Claude) pueda
 * razonar sobre el código sin parsear texto libre.
 */

export type McpErrorCode =
  // Contexto / auth (de context.ts)
  | "NO_BUSINESS"
  | "AMBIGUOUS_BUSINESS"
  | "INVALID_BUSINESS"
  | "INVALID_TOKEN"
  // Gating de plan
  | "PLAN_REQUIRED"
  | "SUBSCRIPTION_INACTIVE"
  // Rate limit
  | "RATE_LIMITED"
  | "DAILY_WRITE_CAP"
  // Permisos OAuth
  | "INSUFFICIENT_SCOPE"
  // Genérico
  | "INTERNAL";

export class McpPlanError extends Error {
  constructor(
    public code: "PLAN_REQUIRED" | "SUBSCRIPTION_INACTIVE",
    message: string,
  ) {
    super(message);
    this.name = "McpPlanError";
  }
}

export class McpRateLimitError extends Error {
  constructor(
    public code: "RATE_LIMITED" | "DAILY_WRITE_CAP",
    message: string,
    public retryAfterSec: number,
  ) {
    super(message);
    this.name = "McpRateLimitError";
  }
}

export class McpScopeError extends Error {
  code = "INSUFFICIENT_SCOPE" as const;
  constructor(message: string) {
    super(message);
    this.name = "McpScopeError";
  }
}

/**
 * Las herramientas de escritura exigen el scope "vitalsync.write" en el token.
 * Antes un token con solo "vitalsync.read" podía crear o cancelar citas.
 */
export function assertScopeFor(kind: "read" | "write", scopes: string[] | undefined): void {
  const required = kind === "write" ? "vitalsync.write" : "vitalsync.read";
  const have = scopes ?? [];
  // write implica poder leer.
  if (have.includes(required) || (kind === "read" && have.includes("vitalsync.write"))) return;
  throw new McpScopeError(
    kind === "write"
      ? "Este acceso es de solo lectura. Vuelve a conectar el asistente y autoriza 'Agendar, cancelar y reagendar citas'."
      : "El acceso no incluye permiso de lectura del negocio.",
  );
}

/** Extrae el código estable de cualquier error conocido del MCP. */
export function mcpErrorCode(err: unknown): McpErrorCode {
  if (err instanceof McpContextError) return err.code;
  if (err instanceof McpPlanError) return err.code;
  if (err instanceof McpRateLimitError) return err.code;
  if (err instanceof McpScopeError) return err.code;
  return "INTERNAL";
}

/**
 * Mensaje accionable y consistente para devolver al cliente MCP.
 * Formato: `[CODE] mensaje`. Incluye pista de reintento cuando aplica.
 */
export function formatMcpError(err: unknown): string {
  const code = mcpErrorCode(err);
  const base = err instanceof Error ? err.message : "Error desconocido";
  if (err instanceof McpRateLimitError) {
    return `[${code}] ${base} Reintenta en ~${err.retryAfterSec}s.`;
  }
  return `[${code}] ${base}`;
}
