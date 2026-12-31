import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, tenantSubscriptions } from "@vitalsync/db";
import { eq } from "drizzle-orm";

export type TenantSubscription = typeof tenantSubscriptions.$inferSelect;

export const getTenantSubscription = cache(
  async (tenantId: string): Promise<TenantSubscription | null> => {
    const sub = await db.query.tenantSubscriptions.findFirst({
      where: eq(tenantSubscriptions.tenantId, tenantId),
    });
    return sub ?? null;
  },
);

export { hasActiveAccess } from "@/lib/billing/subscription-rules";
import { hasActiveAccess } from "@/lib/billing/subscription-rules";

/**
 * Rutas accesibles aunque no haya suscripción activa: facturación (para poder
 * pagar/reactivar) y cambio de contraseña.
 */
function isAllowedWithoutAccess(pathname: string): boolean {
  return (
    pathname.startsWith("/settings/billing") ||
    pathname.startsWith("/settings/password")
  );
}

/**
 * Gate de suscripción. Si el tenant no tiene acceso (trial vencido, cancelado
 * o pausado) y la ruta no es de las permitidas, redirige a facturación.
 *
 * Se invoca desde `(tenant)/template.tsx` (que SÍ se re-ejecuta en cada
 * navegación client-side, a diferencia del layout) y también desde el layout
 * para cubrir la carga inicial.
 */
export async function enforceSubscriptionGate(tenantId: string): Promise<void> {
  const sub = await getTenantSubscription(tenantId);
  if (hasActiveAccess(sub)) return;

  const pathname = (await headers()).get("x-pathname") ?? "";
  if (!isAllowedWithoutAccess(pathname)) {
    redirect("/settings/billing");
  }
}
