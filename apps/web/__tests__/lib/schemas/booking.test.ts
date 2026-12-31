import { describe, it, expect } from "vitest";
import { createBookingSchema } from "@/lib/schemas/booking";

const validUUID = "550e8400-e29b-41d4-a716-446655440000";
const validISO  = "2026-06-15T14:00:00.000Z";

describe("createBookingSchema", () => {
  const valid = {
    clientId: validUUID,
    staffId: validUUID,
    locationId: validUUID,
    startAt: validISO,
    serviceIds: [validUUID],
    notes: "Primera visita",
  };

  it("accepts a fully valid booking", () => {
    expect(createBookingSchema.safeParse(valid).success).toBe(true);
  });

  it("requires staffId", () => {
    const { staffId, ...rest } = valid;
    expect(createBookingSchema.safeParse(rest).success).toBe(false);
  });

  it("requires locationId", () => {
    const { locationId, ...rest } = valid;
    expect(createBookingSchema.safeParse(rest).success).toBe(false);
  });

  it("requires startAt", () => {
    const { startAt, ...rest } = valid;
    expect(createBookingSchema.safeParse(rest).success).toBe(false);
  });

  it("rejects non-ISO startAt", () => {
    const result = createBookingSchema.safeParse({ ...valid, startAt: "2026-06-15" });
    expect(result.success).toBe(false);
  });

  it("requires at least one serviceId", () => {
    const result = createBookingSchema.safeParse({ ...valid, serviceIds: [] });
    expect(result.success).toBe(false);
  });

  it("rejects non-UUID serviceIds", () => {
    const result = createBookingSchema.safeParse({ ...valid, serviceIds: ["not-a-uuid"] });
    expect(result.success).toBe(false);
  });

  it("accepts multiple serviceIds", () => {
    const result = createBookingSchema.safeParse({
      ...valid,
      serviceIds: [validUUID, validUUID],
    });
    expect(result.success).toBe(true);
  });

  it("clientId is optional", () => {
    const { clientId, ...rest } = valid;
    expect(createBookingSchema.safeParse(rest).success).toBe(true);
  });

  it("notes is optional", () => {
    const { notes, ...rest } = valid;
    expect(createBookingSchema.safeParse(rest).success).toBe(true);
  });

  it("rejects notes longer than 2000 characters", () => {
    const result = createBookingSchema.safeParse({ ...valid, notes: "x".repeat(2001) });
    expect(result.success).toBe(false);
  });

  it("rejects non-UUID clientId", () => {
    const result = createBookingSchema.safeParse({ ...valid, clientId: "not-a-uuid" });
    expect(result.success).toBe(false);
  });
});
