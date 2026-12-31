import { getTenantContext } from "@/lib/tenant";
import { enforceSubscriptionGate } from "@/lib/subscription";

/**
 * A diferencia del layout, el template se re-ejecuta en cada navegación
 * client-side: así el gate de suscripción corta el acceso aunque el trial
 * venza con la app abierta.
 */
export default async function TenantTemplate({ children }: { children: React.ReactNode }) {
  const ctx = await getTenantContext();
  if (ctx) await enforceSubscriptionGate(ctx.tenantId);
  return <>{children}</>;
}
