import { describe, expect, it } from "vitest";
import { lineCostCents, unitCostCents } from "@/lib/supplies-format";

describe("unitCostCents", () => {
  it("baja el costo del envase a unidad base", () => {
    // Frasco de 50 ml que cuesta $25.000 → 500 centavos por ml.
    expect(unitCostCents(25_000, 50)).toBe(500);
  });

  it("usa el costo tal cual cuando el insumo no tiene envase", () => {
    expect(unitCostCents(1_200, null)).toBe(1_200);
  });

  it("ignora un tamaño de envase en cero (no divide por cero)", () => {
    expect(unitCostCents(1_200, 0)).toBe(1_200);
  });

  it("no redondea: el costo por unidad puede tener decimales", () => {
    // $30.000 / 700 ml = 42,857… centavos por ml. Redondear aquí arrastraría
    // error en cada consumo.
    expect(unitCostCents(30_000, 700)).toBeCloseTo(42.857, 3);
  });

  it("distingue 'sin costo cargado' de costar cero", () => {
    expect(unitCostCents(null, 50)).toBeNull();
    expect(unitCostCents(undefined, 50)).toBeNull();
    expect(unitCostCents(0, 50)).toBe(0);
  });
});

describe("lineCostCents", () => {
  it("multiplica cantidad por costo unitario y redondea a centavos", () => {
    expect(lineCostCents(10, 500)).toBe(5_000);
  });

  it("redondea una sola vez, al final de la línea", () => {
    // 30 ml a 42,857 c/ml = 1285,71 → 1286, no 30 × 43.
    const unit = unitCostCents(30_000, 700)!;
    expect(lineCostCents(30, unit)).toBe(1_286);
  });

  it("usa el valor absoluto: los consumos van con delta negativo", () => {
    expect(lineCostCents(-10, 500)).toBe(5_000);
  });

  it("propaga la ausencia de costo en vez de inventar un cero", () => {
    expect(lineCostCents(10, null)).toBeNull();
  });
});
