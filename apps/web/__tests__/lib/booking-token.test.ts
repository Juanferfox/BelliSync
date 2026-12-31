import crypto from "node:crypto";
import { describe, it, expect, vi, beforeAll } from "vitest";

const row: { createdAt: Date; endAt: Date } = { createdAt: new Date(), endAt: new Date() };
vi.mock("@vitalsync/db", () => ({
  bookings: { id: "id" },
  db: { query: { bookings: { findFirst: async () => ({ ...row }) } } },
}));

import { createBookingToken, verifyBookingToken, verifyBookingTokenChecked, LEGACY_CUTOFF } from "@/lib/booking/token";

const ID = "b3d0c6c2-1111-4a4a-8b8b-123456789abc";
const legacy = (id: string) =>
  `${id}.${crypto.createHmac("sha256", "dev-secret-change-in-production").update(id).digest("base64url")}`;

describe("token de gestión de citas", () => {
  beforeAll(() => {
    delete process.env.BOOKING_TOKEN_SECRET;
    process.env.BETTER_AUTH_SECRET = "secreto-real-de-prueba";
  });

  it("firma con una clave derivada del secreto (no la clave pública vieja)", () => {
    const t = createBookingToken(ID);
    expect(verifyBookingToken(t)).toBe(ID);
    expect(t).not.toBe(legacy(ID));
    expect(verifyBookingToken(legacy(ID))).toBeNull();
    expect(verifyBookingToken(`${ID}.manipulado`)).toBeNull();
  });

  it("acepta un enlace viejo solo para citas creadas antes del corte y aún vigentes", async () => {
    row.createdAt = new Date(LEGACY_CUTOFF.getTime() - 86_400_000);
    row.endAt = new Date(Date.now() + 86_400_000);
    expect(await verifyBookingTokenChecked(legacy(ID))).toBe(ID);

    row.endAt = new Date(Date.now() - 60_000); // cita ya terminada
    expect(await verifyBookingTokenChecked(legacy(ID))).toBeNull();

    row.createdAt = new Date(LEGACY_CUTOFF.getTime() + 1000); // creada después del corte
    row.endAt = new Date(Date.now() + 86_400_000);
    expect(await verifyBookingTokenChecked(legacy(ID))).toBeNull();
  });
});
