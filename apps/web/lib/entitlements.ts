/**
 * Fuente única de verdad de los planes: límites numéricos y features por plan.
 *
 * Los IDs reales en uso son `starter | plus | extra` (ver settings/billing).
 * El enum de DB `tenant_plan` todavía es legacy (`starter/pro/business/enterprise`);
 * `normalizePlan` absorbe ese desfase hasta que se migre el enum.
 */

export type PlanId = "starter" | "plus" | "extra";

export type Feature =
  // Todos los planes
  | "forms"
  // Plus+
  | "commissions"
  | "cash_close"
  | "accounting"
  | "whatsapp"
  | "mcp"
  | "excel_export"
  | "resources"
  | "branding"
  // Extra-only (Scale)
  | "custom_domain"
  | "audit_trail"
  | "white_label"
  | "excel_import"
  | "landing";

/** Mapea cualquier string de plan (incluido legacy) al PlanId canónico. */
export function normalizePlan(plan: string | null | undefined): PlanId {
  switch (plan) {
    case "plus":
    case "pro": // legacy
      return "plus";
    case "extra":
    case "business": // legacy
    case "enterprise": // legacy
      return "extra";
    case "starter":
    default:
      return "starter";
  }
}

export const PLAN_LIMITS: Record<PlanId, { locations: number; staff: number }> = {
  starter: { locations: 1, staff: 3 },
  plus: { locations: 3, staff: 15 },
  extra: { locations: Infinity, staff: Infinity },
};

// Formularios disponibles en todos los planes; el resto conserva su nivel.
const PLUS_FEATURES: Feature[] = [
  "forms",
  "commissions",
  "cash_close",
  "accounting",
  "whatsapp",
  "mcp",
  "excel_export",
  "resources",
  "branding",
];

const EXTRA_FEATURES: Feature[] = [
  "custom_domain",
  "audit_trail",
  "white_label",
  "excel_import",
  "landing",
];

export const PLAN_FEATURES: Record<PlanId, Set<Feature>> = {
  starter: new Set<Feature>(["forms"]),
  plus: new Set<Feature>(PLUS_FEATURES),
  extra: new Set<Feature>([...PLUS_FEATURES, ...EXTRA_FEATURES]),
};

export function getPlanLimits(plan: string | null | undefined) {
  return PLAN_LIMITS[normalizePlan(plan)];
}

export function hasFeature(
  plan: string | null | undefined,
  feature: Feature,
): boolean {
  return PLAN_FEATURES[normalizePlan(plan)].has(feature);
}

/**
 * Lanza un Error legible si se alcanzó el tope del recurso. Con límite `Infinity`
 * nunca lanza. Usar en server actions de creación.
 */
export function checkPlanLimit(
  currentCount: number,
  limit: number,
  resource: string,
): void {
  if (currentCount >= limit) {
    throw new Error(
      `Tu plan permite hasta ${limit} ${resource}(s). Mejora tu plan para agregar más.`,
    );
  }
}
