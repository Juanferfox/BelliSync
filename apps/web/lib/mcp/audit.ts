import "server-only";
import { withTenantContext, auditLog } from "@vitalsync/db";

interface McpAuditEntry {
  tenantId: string;
  userId: string;
  tool: string;
  entityType?: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
}

/**
 * Registra una acción del MCP en audit_log. Se ejecuta dentro del contexto RLS
 * del tenant. Nunca lanza: una falla de auditoría no debe romper la herramienta.
 */
export async function logMcpAction(entry: McpAuditEntry): Promise<void> {
  try {
    await withTenantContext(entry.tenantId, async (tdb) => {
      await tdb.insert(auditLog).values({
        tenantId: entry.tenantId,
        userId: entry.userId,
        action: `mcp.${entry.tool}`,
        entityType: entry.entityType ?? "mcp_tool",
        entityId: entry.entityId ?? null,
        before: entry.before ?? null,
        after: entry.after ?? null,
        metadata: { channel: "mcp", ...(entry.metadata ?? {}) },
      });
    });
  } catch (err) {
    console.error("[mcp] audit log failed:", err);
  }
}
