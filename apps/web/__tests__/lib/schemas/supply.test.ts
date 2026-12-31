import { describe, expect, it } from "vitest";
import { supplyConsumptionBatchSchema } from "@/lib/schemas/supply";

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";

const base = {
  lines: [{ supplyId: UUID_A, qtyBase: 10 }],
  serviceId: null,
  clientId: null,
  consumedAt: null,
  note: null,
};

describe("supplyConsumptionBatchSchema", () => {
  it("acepta un solo insumo", () => {
    expect(supplyConsumptionBatchSchema.safeParse(base).success).toBe(true);
  });

  it("acepta varios insumos distintos en un mismo registro", () => {
    const res = supplyConsumptionBatchSchema.safeParse({
      ...base,
      lines: [
        { supplyId: UUID_A, qtyBase: 10 },
        { supplyId: UUID_B, qtyBase: 2.5 },
      ],
    });
    expect(res.success).toBe(true);
  });

  it("rechaza el mismo insumo repetido: descontarlo dos veces sería ambiguo", () => {
    const res = supplyConsumptionBatchSchema.safeParse({
      ...base,
      lines: [
        { supplyId: UUID_A, qtyBase: 10 },
        { supplyId: UUID_A, qtyBase: 5 },
      ],
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues[0]?.message).toMatch(/repetidos/i);
    }
  });

  it("rechaza un lote vacío", () => {
    const res = supplyConsumptionBatchSchema.safeParse({ ...base, lines: [] });
    expect(res.success).toBe(false);
  });

  it("rechaza cantidades cero o negativas", () => {
    for (const qtyBase of [0, -1]) {
      const res = supplyConsumptionBatchSchema.safeParse({
        ...base,
        lines: [{ supplyId: UUID_A, qtyBase }],
      });
      expect(res.success).toBe(false);
    }
  });

  it("rechaza un supplyId que no es uuid", () => {
    const res = supplyConsumptionBatchSchema.safeParse({
      ...base,
      lines: [{ supplyId: "no-es-uuid", qtyBase: 1 }],
    });
    expect(res.success).toBe(false);
  });

  it("conserva servicio, cliente, fecha y nota comunes al lote", () => {
    const res = supplyConsumptionBatchSchema.safeParse({
      ...base,
      serviceId: UUID_B,
      clientId: UUID_A,
      consumedAt: "2026-08-01",
      note: "Sesión doble",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.serviceId).toBe(UUID_B);
      expect(res.data.clientId).toBe(UUID_A);
      expect(res.data.consumedAt).toBe("2026-08-01");
      expect(res.data.note).toBe("Sesión doble");
    }
  });

  it("limita el tamaño del lote", () => {
    const lines = Array.from({ length: 51 }, (_, i) => ({
      supplyId: `${String(i).padStart(8, "0")}-1111-4111-8111-111111111111`,
      qtyBase: 1,
    }));
    expect(supplyConsumptionBatchSchema.safeParse({ ...base, lines }).success).toBe(false);
  });
});
