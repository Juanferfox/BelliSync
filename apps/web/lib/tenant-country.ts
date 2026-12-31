/**
 * País por defecto (ISO) de un tenant, leído de `tenants.settings.defaultCountry`.
 * Determina el indicativo telefónico por defecto en formularios y el país que se
 * asigna a clientes creados desde el flujo público de reservas. Default "CO".
 *
 * Ej.: GioSpa (clientes de EEUU) → settings.defaultCountry = "US".
 */
export function tenantDefaultCountry(
  settings: Record<string, unknown> | null | undefined,
): string {
  const c = (settings?.defaultCountry as string | undefined)?.toUpperCase();
  return c || "CO";
}
