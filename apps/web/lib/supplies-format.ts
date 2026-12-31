/**
 * Formato de cantidades de insumo. Las cantidades se guardan SIEMPRE en
 * unidad base (ml, g, unidad); el envase es informativo, así que se muestra
 * entre paréntesis cuando el insumo lo tiene ("150 ml (3 frascos)").
 */

const fmt = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 2 });

export function qtyLabel(
  qty: number,
  unit: string,
  containerSize: number | null,
  containerLabel: string | null,
): string {
  const u = unit === "unidad" ? "und" : unit;
  const base = `${fmt(qty)} ${u}`;
  if (containerSize && containerSize > 0) {
    return `${base} (${fmt(qty / containerSize)} ${containerLabel || "envases"})`;
  }
  return base;
}

/**
 * Costo por UNIDAD BASE de un insumo, a partir de lo que se guarda en
 * `supplies.cost_cents` — que es el costo POR ENVASE cuando el insumo tiene
 * envase definido, y por unidad base cuando no.
 *
 * Devuelve `null` cuando el insumo no tiene costo cargado: es distinto de
 * costar cero y quien lo muestre debe distinguirlo, o el reporte haría pasar
 * insumos sin precio por insumos gratis.
 */
export function unitCostCents(
  costCents: number | null | undefined,
  containerSize: number | null | undefined,
): number | null {
  if (costCents == null) return null;
  if (containerSize != null && containerSize > 0) return costCents / containerSize;
  return costCents;
}

/** Costo total de una línea, redondeado a centavos. `null` si no hay costo. */
export function lineCostCents(
  qtyBase: number,
  unitCost: number | null,
): number | null {
  if (unitCost == null) return null;
  return Math.round(Math.abs(qtyBase) * unitCost);
}

/** Etiqueta legible del origen de un movimiento del kardex. */
export function movementSourceLabel(refType: string | null): string {
  switch (refType) {
    case "booking":
      return "Cita";
    case "order":
      return "Venta POS";
    case "client_package_session":
      return "Sesión de paquete";
    case "manual":
      return "Registro manual";
    default:
      return "—";
  }
}
