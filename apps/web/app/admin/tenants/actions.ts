"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db, tenants, tenantSubscriptions, tenantDeletionLog } from "@vitalsync/db";
import { eq, sql } from "drizzle-orm";
import { getSuperAdmin } from "@/lib/super-admin";
import { logAdminAction } from "@/lib/admin-audit";
import { cancelMpSubscription } from "@vitalsync/payments/mercadopago-subscriptions";

const VALID_PLANS = ["starter", "plus", "extra"] as const;

const grantSchema = z.object({
  tenantId: z.string().uuid(),
  plan: z.enum(VALID_PLANS),
  months: z.coerce.number().int().min(1).max(36),
});

/**
 * Superpoder: otorga (o renueva) manualmente una suscripción a un tenant.
 * Marca status="active" por `months` meses. Útil para cortesías o reclamos.
 */
export async function grantSubscription(input: {
  tenantId: string;
  plan: string;
  months: number;
}) {
  const admin = await getSuperAdmin();
  if (!admin) return { error: "Forbidden" };

  const parsed = grantSchema.safeParse(input);
  if (!parsed.success) return { error: "Datos inválidos" };
  const { tenantId, plan, months } = parsed.data;

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    columns: { id: true },
  });
  if (!tenant) return { error: "Tenant no encontrado" };

  const existing = await db.query.tenantSubscriptions.findFirst({
    where: eq(tenantSubscriptions.tenantId, tenantId),
  });

  const now = new Date();
  const periodStart = now.toISOString().slice(0, 10);
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + months, now.getDate())
    .toISOString()
    .slice(0, 10);

  await db
    .insert(tenantSubscriptions)
    .values({
      tenantId,
      plan,
      status: "active",
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: false,
    })
    .onConflictDoUpdate({
      target: tenantSubscriptions.tenantId,
      set: {
        plan,
        status: "active",
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
      },
    });

  await db.update(tenants).set({ status: "active" }).where(eq(tenants.id, tenantId));

  await logAdminAction({
    tenantId,
    adminUserId: admin.id as string,
    adminEmail: admin.email ?? "",
    action: "admin.subscription.grant",
    before: existing ? { plan: existing.plan, status: existing.status } : null,
    after: { plan, status: "active", months, currentPeriodEnd: periodEnd },
  });

  revalidatePath("/admin/tenants");
  return { success: true };
}

/**
 * Superpoder: revoca la suscripción de un tenant (corta el acceso).
 * Si tenía suscripción en Mercado Pago, también la cancela para no seguir
 * cobrando.
 */
export async function revokeSubscription(input: { tenantId: string }) {
  const admin = await getSuperAdmin();
  if (!admin) return { error: "Forbidden" };

  const parsed = z.object({ tenantId: z.string().uuid() }).safeParse(input);
  if (!parsed.success) return { error: "Datos inválidos" };
  const { tenantId } = parsed.data;

  const sub = await db.query.tenantSubscriptions.findFirst({
    where: eq(tenantSubscriptions.tenantId, tenantId),
  });
  if (!sub) return { error: "El tenant no tiene suscripción" };

  if (sub.mpPreapprovalId) {
    await cancelMpSubscription(sub.mpPreapprovalId);
  }

  await db
    .update(tenantSubscriptions)
    .set({ status: "cancelled", cancelAtPeriodEnd: true })
    .where(eq(tenantSubscriptions.tenantId, tenantId));

  await db.update(tenants).set({ status: "suspended" }).where(eq(tenants.id, tenantId));

  await logAdminAction({
    tenantId,
    adminUserId: admin.id as string,
    adminEmail: admin.email ?? "",
    action: "admin.subscription.revoke",
    before: { plan: sub.plan, status: sub.status },
    after: { status: "cancelled" },
  });

  revalidatePath("/admin/tenants");
  return { success: true };
}

// ── Eliminar tenant (IRREVERSIBLE) ─────────────────────────────────────────────

const deleteSchema = z.object({
  tenantId: z.string().uuid(),
  // Confirmación: el admin debe escribir el slug EXACTO del tenant.
  confirmSlug: z.string().min(1),
});

/**
 * Borra un tenant y TODOS sus datos. Irreversible.
 *
 * Salvaguardas:
 *  - Solo super-admin.
 *  - Doble confirmación: el slug escrito debe coincidir con el del tenant.
 *  - Cancela la suscripción de Mercado Pago (deja de cobrar).
 *  - Elimina la instancia de WhatsApp (Evolution) — best-effort.
 *  - Borrado en orden dentro de una transacción (las FK RESTRICT intra-tenant
 *    obligan a vaciar bookings/orders/etc. antes del cascade del tenant).
 *  - Deja un registro permanente en tenant_deletion_log (sobrevive al borrado).
 */
export async function deleteTenant(input: {
  tenantId: string;
  confirmSlug: string;
}): Promise<{ success: true } | { error: string }> {
  const admin = await getSuperAdmin();
  if (!admin) return { error: "Forbidden" };

  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) return { error: "Datos inválidos" };
  const { tenantId, confirmSlug } = parsed.data;

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    columns: { id: true, slug: true, name: true },
  });
  if (!tenant) return { error: "Tenant no encontrado" };

  if (confirmSlug.trim() !== tenant.slug) {
    return { error: `El texto no coincide. Escribe exactamente el slug: ${tenant.slug}` };
  }

  // Snapshot para el log permanente (qué se borró).
  const countRows = await db.execute<{ entidad: string; n: number }>(sql`
    SELECT 'clients' AS entidad, count(*)::int AS n FROM clients WHERE tenant_id = ${tenantId}
    UNION ALL SELECT 'bookings', count(*)::int FROM bookings WHERE tenant_id = ${tenantId}
    UNION ALL SELECT 'orders', count(*)::int FROM orders WHERE tenant_id = ${tenantId}
    UNION ALL SELECT 'staff', count(*)::int FROM staff WHERE tenant_id = ${tenantId}
    UNION ALL SELECT 'services', count(*)::int FROM services WHERE tenant_id = ${tenantId}
  `);
  const snapshot = Object.fromEntries(
    (countRows.rows ?? countRows as unknown as { entidad: string; n: number }[]).map(
      (r) => [r.entidad, Number(r.n)],
    ),
  );

  // 1. Cancelar suscripción de Mercado Pago si la hay (no seguir cobrando).
  const sub = await db.query.tenantSubscriptions.findFirst({
    where: eq(tenantSubscriptions.tenantId, tenantId),
    columns: { mpPreapprovalId: true },
  });
  if (sub?.mpPreapprovalId) {
    await cancelMpSubscription(sub.mpPreapprovalId).catch(() => {});
  }

  // 2. Eliminar la instancia de WhatsApp (Evolution). Best-effort.
  const evoUrl = process.env.EVOLUTION_API_URL;
  const evoKey = process.env.EVOLUTION_API_KEY;
  if (evoUrl && evoKey) {
    await fetch(`${evoUrl}/instance/logout/${tenant.slug}`, {
      method: "DELETE",
      headers: { apikey: evoKey },
    }).catch(() => {});
    await fetch(`${evoUrl}/instance/delete/${tenant.slug}`, {
      method: "DELETE",
      headers: { apikey: evoKey },
    }).catch(() => {});
  }

  // 3. Borrado en orden (las FK RESTRICT intra-tenant exigen vaciar estas tablas
  //    antes del cascade del tenant). Verificado contra el esquema real.
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`DELETE FROM bookings WHERE tenant_id = ${tenantId}`);
      await tx.execute(sql`DELETE FROM orders WHERE tenant_id = ${tenantId}`);
      await tx.execute(sql`DELETE FROM client_forms WHERE tenant_id = ${tenantId}`);
      await tx.execute(sql`DELETE FROM client_packages WHERE tenant_id = ${tenantId}`);
      await tx.execute(sql`DELETE FROM expenses WHERE tenant_id = ${tenantId}`);
      await tx.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}`);
    });
  } catch (err) {
    console.error("[admin] deleteTenant failed:", err);
    return { error: "No se pudo eliminar el tenant. Revisa los logs." };
  }

  // 4. Registro permanente (fuera del cascade — sin tenant_id FK).
  await db.insert(tenantDeletionLog).values({
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    tenantName: tenant.name,
    deletedByUserId: (admin.id as string) ?? null,
    deletedByEmail: admin.email ?? "",
    snapshot,
  });

  revalidatePath("/admin/tenants");
  return { success: true };
}
