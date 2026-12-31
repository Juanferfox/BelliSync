import { describe, expect, it } from "vitest";
import { productMovementSchema } from "@/lib/schemas/product";

const PRODUCT_ID = "11111111-1111-4111-8111-111111111111";

describe("productMovementSchema", () => {
  it("acepta ingresos de compra con fecha y observación", () => {
    const result = productMovementSchema.safeParse({
      productId: PRODUCT_ID,
      type: "purchase",
      delta: 12,
      occurredAt: "2026-09-17",
      note: "Compra a proveedor",
    });

    expect(result.success).toBe(true);
  });

  it("rechaza compras que disminuyen el inventario", () => {
    const result = productMovementSchema.safeParse({
      productId: PRODUCT_ID,
      type: "purchase",
      delta: -12,
    });

    expect(result.success).toBe(false);
  });

  it("acepta ajustes negativos para registrar una disminución", () => {
    const result = productMovementSchema.safeParse({
      productId: PRODUCT_ID,
      type: "adjustment",
      delta: -3,
    });

    expect(result.success).toBe(true);
  });

  it("rechaza movimientos de cero unidades", () => {
    const result = productMovementSchema.safeParse({
      productId: PRODUCT_ID,
      type: "adjustment",
      delta: 0,
    });

    expect(result.success).toBe(false);
  });
});
