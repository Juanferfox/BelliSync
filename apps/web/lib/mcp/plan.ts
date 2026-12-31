import "server-only";
import { getTenantSubscription, hasActiveAccess } from "@/lib/subscription";
import { hasFeature } from "@/lib/entitlements";
import { McpPlanError } from "./errors";

/**
 * Gating del MCP por plan + suscripción. El MCP es feature premium (plus/extra,
 * ver entitlements `mcp`). Se valida en cada llamada porque el plan puede cambiar
 * entre una llamada y otra (downgrade, trial vencido).
 *
 * Lanza `McpPlanError` accionable si el tenant no tiene acceso.
 */
export async function assertMcpPlan(tenantId: string): Promise<void> {
  const sub = await getTenantSubscription(tenantId);

  if (!hasActiveAccess(sub)) {
    throw new McpPlanError(
      "SUBSCRIPTION_INACTIVE",
      "La suscripción del negocio no está activa. Reactívala en BelliSync › Ajustes › Facturación.",
    );
  }

  if (!hasFeature(sub?.plan, "mcp")) {
    throw new McpPlanError(
      "PLAN_REQUIRED",
      "El acceso desde asistentes IA (MCP) requiere el plan Plus o Scale. Mejora tu plan en BelliSync › Ajustes › Facturación.",
    );
  }
}
