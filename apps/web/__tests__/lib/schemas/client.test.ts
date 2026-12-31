import { describe, it, expect } from "vitest";
import { clientSchema } from "@/lib/schemas/client";

describe("clientSchema", () => {
  const valid = {
    name: "Amparito García",
    email: "cliente@example.com",
    phone: "3001234567",
    dob: "1990-05-20",
    tags: ["VIP", "frecuente"],
    notes: "Cliente preferencial",
    documentId: "1234567890",
    address: "Cra 15 # 80-20",
    city: "Bogotá",
    neighborhood: "Chapinero",
    department: "Cundinamarca",
    country: "CO",
  };

  it("accepts a fully valid client", () => {
    expect(clientSchema.safeParse(valid).success).toBe(true);
  });

  it("requires name", () => {
    const result = clientSchema.safeParse({ ...valid, name: "" });
    expect(result.success).toBe(false);
  });

  it("rejects name longer than 255 characters", () => {
    const result = clientSchema.safeParse({ ...valid, name: "A".repeat(256) });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email", () => {
    const result = clientSchema.safeParse({ ...valid, email: "not-an-email" });
    expect(result.success).toBe(false);
  });

  it("accepts empty string as email (optional)", () => {
    const result = clientSchema.safeParse({ ...valid, email: "" });
    expect(result.success).toBe(true);
  });

  it("accepts null email", () => {
    const result = clientSchema.safeParse({ ...valid, email: null });
    expect(result.success).toBe(true);
  });

  it("accepts missing optional fields", () => {
    const minimal = { name: "Juan" };
    expect(clientSchema.safeParse(minimal).success).toBe(true);
  });

  it("defaults tags to empty array when absent", () => {
    const result = clientSchema.safeParse({ name: "Test" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.tags).toEqual([]);
  });

  it("defaults country to CO when absent", () => {
    const result = clientSchema.safeParse({ name: "Test" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.country).toBe("CO");
  });

  it("rejects notes longer than 5000 characters", () => {
    const result = clientSchema.safeParse({ ...valid, notes: "x".repeat(5001) });
    expect(result.success).toBe(false);
  });

  it("accepts a valid dob string", () => {
    const result = clientSchema.safeParse({ ...valid, dob: "1994-03-15" });
    expect(result.success).toBe(true);
  });

  it("accepts null dob", () => {
    const result = clientSchema.safeParse({ ...valid, dob: null });
    expect(result.success).toBe(true);
  });
});
