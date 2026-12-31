import { redirect } from "next/navigation";
import { getTenantContext, type TenantContext } from "@/lib/tenant";
import { requireMembership } from "@/lib/require-membership";
import { enforceSubscriptionGate } from "@/lib/subscription";

/**
 * Gate de cada página protegida del grupo (tenant): sesión + membresía en el
 * tenant + suscripción activa.
 *
 * IMPORTANTE: la sesión se valida AQUÍ y no solo en el layout. En una
 * navegación client-side (petición RSC) Next.js no re-ejecuta los layouts que
 * el cliente ya tiene, así que un layout NO protege los datos de la página:
 * sin esta comprobación, una petición RSC sin sesión devolvía la página
 * renderizada (lista de clientes, reportes…).
 *
 * enforceSubscriptionGate ya permite /settings/billing y /settings/password.
 */
export async function requireTenantAccess(): Promise<TenantContext> {
  const ctx = await getTenantContext();
  if (!ctx) redirect("/sign-in");
  const member = await requireMembership();
  if (!member || member.tenantId !== ctx.tenantId) redirect("/sign-in");
  await enforceSubscriptionGate(ctx.tenantId);
  return ctx;
}
