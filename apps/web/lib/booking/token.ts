/**
 * Signed booking client tokens.
 *
 * Format: `{bookingId}.{HMAC-SHA256(bookingId, secret) as base64url}`
 *
 * This keeps the manage-link stateless (no extra DB column) while ensuring
 * that only the server can issue valid tokens — a raw bookingId UUID is not
 * a valid token.
 *
 * Env var required: BOOKING_TOKEN_SECRET (min 32 random bytes as hex/base64)
 * Fallback to "dev-secret-change-in-production" so dev works without config,
 * but the app warns at startup if running in production without the variable.
 */
import crypto from "node:crypto";

const LEGACY_SECRET = "dev-secret-change-in-production";

/**
 * Antes, sin BOOKING_TOKEN_SECRET en producción, se firmaba con LEGACY_SECRET
 * (público en el repo). Ahora, si falta la variable, se deriva una clave de
 * BETTER_AUTH_SECRET (secreta). Los enlaces viejos solo se aceptan para citas
 * creadas antes de LEGACY_CUTOFF y que aún no terminaron (ver
 * verifyBookingTokenChecked), para no romper los enlaces ya enviados.
 */
function getSecret(): string {
  const explicit = process.env.BOOKING_TOKEN_SECRET;
  if (explicit) return explicit;
  const base = process.env.BETTER_AUTH_SECRET;
  if (base) return crypto.createHmac("sha256", base).update("booking-token-v1").digest("hex");
  if (process.env.NODE_ENV === "production") {
    throw new Error("Falta BOOKING_TOKEN_SECRET/BETTER_AUTH_SECRET en producción");
  }
  return LEGACY_SECRET;
}

function sign(bookingId: string, secret: string = getSecret()): string {
  return crypto.createHmac("sha256", secret).update(bookingId).digest("base64url");
}

function sigMatches(bookingId: string, providedSig: string, secret: string): boolean {
  try {
    const a = Buffer.from(sign(bookingId, secret), "base64url");
    const b = Buffer.from(providedSig, "base64url");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Citas creadas antes de este instante conservan su enlace viejo. */
export const LEGACY_CUTOFF = new Date("2026-11-26T00:00:00Z");

/** Generate a signed token for a booking manage link. */
export function createBookingToken(bookingId: string): string {
  return `${bookingId}.${sign(bookingId)}`;
}

/**
 * Verifica un token firmado con la clave actual. Devuelve el bookingId o null.
 */
export function verifyBookingToken(token: string): string | null {
  const dotIndex = token.lastIndexOf(".");
  if (dotIndex === -1) return null;
  const bookingId = token.slice(0, dotIndex);
  const providedSig = token.slice(dotIndex + 1);
  return sigMatches(bookingId, providedSig, getSecret()) ? bookingId : null;
}

/**
 * Como verifyBookingToken, pero además acepta enlaces firmados con la clave
 * vieja si la cita se creó antes de LEGACY_CUTOFF y todavía no terminó.
 */
export async function verifyBookingTokenChecked(token: string): Promise<string | null> {
  const current = verifyBookingToken(token);
  if (current) return current;
  const dotIndex = token.lastIndexOf(".");
  if (dotIndex === -1) return null;
  const bookingId = token.slice(0, dotIndex);
  const providedSig = token.slice(dotIndex + 1);
  if (getSecret() === LEGACY_SECRET || !sigMatches(bookingId, providedSig, LEGACY_SECRET)) return null;
  const { db, bookings } = await import("@vitalsync/db");
  const { eq } = await import("drizzle-orm");
  const row = await db.query.bookings.findFirst({
    where: eq(bookings.id, bookingId),
    columns: { createdAt: true, endAt: true },
  }).catch(() => null);
  if (!row) return null;
  if (row.createdAt >= LEGACY_CUTOFF || row.endAt < new Date()) return null;
  return bookingId;
}
