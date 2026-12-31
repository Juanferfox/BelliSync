/**
 * Reglas de consumo de insumos. Módulo puro, sin acceso a base de datos, para
 * que la regla de negocio se pueda probar y razonar aislada del I/O
 * (`supplies-consumption.ts` es el que toca la BD y es `server-only`).
 */

/** Cantidad real usada de un insumo, capturada al prestar el servicio. */
export type SupplyOverride = { supplyId: string; qty: number };

/** Línea de receta: cuánto consume un servicio de un insumo. */
export type RecipeLine = {
  serviceId: string;
  supplyId: string;
  qtyPerService: string | number;
};

/**
 * Decide cuánto se descuenta de cada insumo.
 *
 * - Con `overrides`, mandan las cantidades reales capturadas al prestar el
 *   servicio y la receta se ignora por completo (una clienta gasta más crema
 *   que otra). Una lista vacía significa "no gasté nada" → no se descuenta.
 * - Sin `overrides`, se multiplica la receta por las veces prestado, que es
 *   el comportamiento histórico.
 */
export function resolveConsumptionTotals(
  recipes: RecipeLine[],
  serviceCounts: Map<string, number>,
  overrides?: SupplyOverride[] | null,
): { totals: Map<string, number>; originService: Map<string, string> } {
  const totals = new Map<string, number>();
  const originService = new Map<string, string>();

  if (Array.isArray(overrides)) {
    const firstService = [...serviceCounts.keys()].find(
      (id) => (serviceCounts.get(id) ?? 0) > 0,
    );
    for (const o of overrides) {
      const qty = Number(o.qty);
      if (!Number.isFinite(qty) || qty <= 0) continue;
      totals.set(o.supplyId, (totals.get(o.supplyId) ?? 0) + qty);
      if (firstService && !originService.has(o.supplyId)) {
        originService.set(o.supplyId, firstService);
      }
    }
    return { totals, originService };
  }

  for (const r of recipes) {
    const times = serviceCounts.get(r.serviceId) ?? 0;
    const qty = Number(r.qtyPerService) * times;
    if (qty <= 0) continue;
    totals.set(r.supplyId, (totals.get(r.supplyId) ?? 0) + qty);
    if (!originService.has(r.supplyId)) originService.set(r.supplyId, r.serviceId);
  }
  return { totals, originService };
}
