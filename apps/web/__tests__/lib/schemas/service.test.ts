import { describe, it, expect } from "vitest";
import { serviceSchema } from "@/lib/schemas/service";

describe("serviceSchema", () => {
  const valid = {
    name: "Limpieza facial",
    description: "Tratamiento facial profundo",
    durationMinutes: 60,
    priceCents: 80000,
    costCents: 25000,
    commissionPercent: 10,
    sessions: 1,
    isActive: true,
  };

  it("accepts a fully valid service", () => {
    expect(serviceSchema.safeParse(valid).success).toBe(true);
  });

  it("defaults costCents to 0 when omitted", () => {
    const { costCents: _omit, ...withoutCost } = valid;
    const result = serviceSchema.safeParse(withoutCost);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.costCents).toBe(0);
  });

  it("coerces a numeric string cost", () => {
    const result = serviceSchema.safeParse({ ...valid, costCents: "30000" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.costCents).toBe(30000);
  });

  it("rejects a negative cost", () => {
    const result = serviceSchema.safeParse({ ...valid, costCents: -5 });
    expect(result.success).toBe(false);
  });

  it("rejects a non-integer cost", () => {
    const result = serviceSchema.safeParse({ ...valid, costCents: 12.5 });
    expect(result.success).toBe(false);
  });

  it("requires a name", () => {
    const result = serviceSchema.safeParse({ ...valid, name: "" });
    expect(result.success).toBe(false);
  });
});
