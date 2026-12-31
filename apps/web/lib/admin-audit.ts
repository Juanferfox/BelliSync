import { db, auditLog } from "@vitalsync/db";

/**
 * Registra una acción de super-admin en el audit trail del tenant afectado.
 * Pensado para "superpoderes" (otorgar/revocar suscripciones, etc.) de modo
 * que toda intervención manual quede trazada.
 */
export async function logAdminAction(params: {
  tenantId: string;
  adminUserId: string;
  adminEmail: string;
  action: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
}): Promise<void> {
  try {
    await db.insert(auditLog).values({
      tenantId: params.tenantId,
      userId: params.adminUserId,
      action: params.action,
      entityType: "subscription",
      entityId: params.entityId ?? params.tenantId,
      before: params.before ?? null,
      after: params.after ?? null,
      metadata: { bySuperAdmin: params.adminEmail },
    });
  } catch {
    // El audit log no debe tumbar la operación principal.
  }
}
