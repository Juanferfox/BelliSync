import { describe, expect, it } from "vitest";
import { resolveConsumptionTotals, type RecipeLine } from "@/lib/supplies-rules";

/**
 * La regla que decide cuánto insumo se descuenta. Lo que se protege aquí es
 * que agregar el ajuste manual NO cambiara el comportamiento histórico: sin
 * overrides, la receta se sigue aplicando igual que siempre.
 */

const RECIPES: RecipeLine[] = [
  { serviceId: "svc-1", supplyId: "crema", qtyPerService: "20" },
  { serviceId: "svc-1", supplyId: "guantes", qtyPerService: "2" },
  { serviceId: "svc-2", supplyId: "crema", qtyPerService: "5" },
];

describe("resolveConsumptionTotals — sin ajuste (comportamiento histórico)", () => {
  it("aplica la receta del servicio", () => {
    const { totals } = resolveConsumptionTotals(RECIPES, new Map([["svc-1", 1]]));
    expect(totals.get("crema")).toBe(20);
    expect(totals.get("guantes")).toBe(2);
  });

  it("multiplica por las veces que se prestó el servicio", () => {
    const { totals } = resolveConsumptionTotals(RECIPES, new Map([["svc-1", 3]]));
    expect(totals.get("crema")).toBe(60);
    expect(totals.get("guantes")).toBe(6);
  });

  it("suma el mismo insumo recetado por varios servicios", () => {
    const { totals } = resolveConsumptionTotals(
      RECIPES,
      new Map([
        ["svc-1", 1],
        ["svc-2", 2],
      ]),
    );
    // 20 (svc-1) + 5×2 (svc-2)
    expect(totals.get("crema")).toBe(30);
  });

  it("no descuenta nada si el servicio no tiene receta", () => {
    const { totals } = resolveConsumptionTotals([], new Map([["svc-9", 1]]));
    expect(totals.size).toBe(0);
  });

  it("atribuye el movimiento al servicio que lo originó", () => {
    const { originService } = resolveConsumptionTotals(RECIPES, new Map([["svc-1", 1]]));
    expect(originService.get("crema")).toBe("svc-1");
  });
});

describe("resolveConsumptionTotals — con ajuste manual", () => {
  it("reemplaza la receta por las cantidades reales", () => {
    const { totals } = resolveConsumptionTotals(RECIPES, new Map([["svc-1", 1]]), [
      { supplyId: "crema", qty: 35 },
    ]);
    // La receta decía 20; se usó 35. Y los guantes no se usaron.
    expect(totals.get("crema")).toBe(35);
    expect(totals.has("guantes")).toBe(false);
  });

  it("permite insumos que no estaban recetados", () => {
    const { totals } = resolveConsumptionTotals(RECIPES, new Map([["svc-1", 1]]), [
      { supplyId: "aceite-especial", qty: 10 },
    ]);
    expect(totals.get("aceite-especial")).toBe(10);
  });

  it("una lista vacía significa 'no gasté nada'", () => {
    const { totals } = resolveConsumptionTotals(RECIPES, new Map([["svc-1", 1]]), []);
    expect(totals.size).toBe(0);
  });

  it("ignora cantidades cero, negativas o no numéricas", () => {
    const { totals } = resolveConsumptionTotals(RECIPES, new Map([["svc-1", 1]]), [
      { supplyId: "a", qty: 0 },
      { supplyId: "b", qty: -5 },
      { supplyId: "c", qty: Number.NaN },
      { supplyId: "d", qty: 7 },
    ]);
    expect([...totals.keys()]).toEqual(["d"]);
  });

  it("suma si el mismo insumo viene repetido", () => {
    const { totals } = resolveConsumptionTotals(RECIPES, new Map([["svc-1", 1]]), [
      { supplyId: "crema", qty: 10 },
      { supplyId: "crema", qty: 5 },
    ]);
    expect(totals.get("crema")).toBe(15);
  });

  it("no multiplica el ajuste por las veces prestado: es la cantidad real", () => {
    const { totals } = resolveConsumptionTotals(RECIPES, new Map([["svc-1", 3]]), [
      { supplyId: "crema", qty: 40 },
    ]);
    expect(totals.get("crema")).toBe(40);
  });
});
