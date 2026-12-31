import "server-only";

import { db, auditLog } from "@vitalsync/db";

interface AuditEntry {
  tenantId: string;
  userId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

/**
 * Insert an audit log entry. Never throws — audit failures must not break
 * the business operation that called this.
 */
export async function logAudit(entry: AuditEntry): Promise<void> {
  try {
    const diff: Record<string, { from: unknown; to: unknown }> = {};
    if (entry.before && entry.after) {
      for (const [key, value] of Object.entries(entry.after)) {
        if (entry.before[key] !== value) {
          diff[key] = { from: entry.before[key], to: value };
        }
      }
    }

    await db.insert(auditLog).values({
      tenantId: entry.tenantId,
      userId: entry.userId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      before: entry.before ?? null,
      after: entry.after ?? null,
      diff: Object.keys(diff).length > 0 ? (diff as Record<string, unknown>) : null,
    });
  } catch (err) {
    console.error("[audit] Failed to log:", err);
  }
}
