import { redirect } from "next/navigation";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getTenantSubscription } from "@/lib/subscription";
import { hasFeature, type Feature } from "@/lib/entitlements";
import { type TenantContext } from "@/lib/tenant";

/**
 * Gate por feature de plan. Valida primero la suscripción activa
 * (`requireTenantAccess`) y luego que el plan del tenant incluya la feature.
 * Si no la incluye, redirige a facturación para el upsell.
 *
 * Es el gate de seguridad real: cubre el acceso por URL directa, no sólo la
 * visibilidad en el menú.
 */
export async function requireFeature(feature: Feature): Promise<TenantContext> {
  const ctx = await requireTenantAccess();
  const sub = await getTenantSubscription(ctx.tenantId);
  if (!hasFeature(sub?.plan, feature)) {
    redirect("/settings/billing");
  }
  return ctx;
}

/**
 * Variante para SERVER ACTIONS (no redirige): devuelve true si el plan del
 * tenant actual incluye la feature. Úsala al inicio de acciones mutadoras de
 * módulos gateados — la página ya está protegida, pero una action puede
 * invocarse directo por red.
 */
export async function actionHasFeature(feature: Feature): Promise<boolean> {
  const { getTenantContext } = await import("@/lib/tenant");
  const ctx = await getTenantContext();
  if (!ctx) return false;
  const sub = await getTenantSubscription(ctx.tenantId);
  return hasFeature(sub?.plan, feature);
}
