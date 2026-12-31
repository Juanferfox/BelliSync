import "server-only";
import { db, bookings, staffGoogleSettings } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { DEFAULT_BUSINESS_TZ } from "@/lib/booking/timezone";

/**
 * Sincronización unidireccional VitalSync → Google Calendar, por profesional.
 *
 * Reglas de diseño:
 * - NUNCA bloquea el flujo de citas: todas las funciones sync* atrapan sus
 *   errores y solo loguean. Los callers además las invocan con .catch().
 * - Tokens cifrados en reposo (lib/crypto), refresco automático del
 *   access_token cuando expira.
 * - Si Google revoca el refresh_token (invalid_grant), se desactiva
 *   syncEnabled para que el panel muestre "reconectar".
 */

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const CALENDAR_API = "https://www.googleapis.com/calendar/v3";

type StaffGoogle = typeof staffGoogleSettings.$inferSelect;

export function isCalendarConnected(s: StaffGoogle | null): boolean {
  return !!s?.accessToken && !!s?.refreshToken && !!s?.googleEmail;
}

/** Devuelve un access_token vigente (refrescando si hace falta) o null. */
async function getValidAccessToken(
  settings: StaffGoogle,
): Promise<string | null> {
  if (!settings.accessToken || !settings.refreshToken || !settings.syncEnabled) {
    return null;
  }

  // Token aún vigente (margen de 60s).
  if (settings.expiresAt && settings.expiresAt.getTime() > Date.now() + 60_000) {
    try {
      return decryptSecret(settings.accessToken);
    } catch {
      return null;
    }
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  let refreshToken: string;
  try {
    refreshToken = decryptSecret(settings.refreshToken);
  } catch {
    return null;
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    // Token revocado o inválido → pausar sync para que el panel pida reconexión.
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (body.error === "invalid_grant") {
      await db
        .update(staffGoogleSettings)
        .set({ syncEnabled: false, updatedAt: new Date() })
        .where(eq(staffGoogleSettings.staffId, settings.staffId));
    }
    console.error("[gcal] Token refresh failed:", res.status, body.error);
    return null;
  }

  const tokens = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!tokens.access_token) return null;

  await db
    .update(staffGoogleSettings)
    .set({
      accessToken: encryptSecret(tokens.access_token),
      expiresAt: tokens.expires_in
        ? new Date(Date.now() + tokens.expires_in * 1000)
        : null,
      updatedAt: new Date(),
    })
    .where(eq(staffGoogleSettings.staffId, settings.staffId));

  return tokens.access_token;
}

interface BookingForSync {
  id: string;
  tenantId: string;
  staffId: string;
  startAt: Date;
  endAt: Date;
  notes: string | null;
  googleEventId: string | null;
  clientName: string | null;
  clientPhone: string | null;
  serviceNames: string[];
  tz: string;
}

async function loadBooking(bookingId: string): Promise<BookingForSync | null> {
  const b = await db.query.bookings.findFirst({
    where: eq(bookings.id, bookingId),
    with: {
      client: { columns: { name: true, phone: true } },
      services: { with: { service: { columns: { name: true } } } },
      location: { columns: { timezone: true } },
    },
  });
  if (!b) return null;
  return {
    id: b.id,
    tenantId: b.tenantId,
    staffId: b.staffId,
    startAt: b.startAt,
    endAt: b.endAt,
    notes: b.notes ?? null,
    googleEventId: b.googleEventId ?? null,
    clientName: b.client?.name ?? null,
    clientPhone: b.client?.phone ?? null,
    serviceNames: b.services
      .map((s) => s.service?.name)
      .filter((n): n is string => !!n),
    tz: b.location?.timezone || DEFAULT_BUSINESS_TZ,
  };
}

function buildEventPayload(b: BookingForSync) {
  const servicePart = b.serviceNames.length
    ? b.serviceNames.join(", ")
    : "Cita";
  const summary = b.clientName
    ? `${servicePart} — ${b.clientName}`
    : servicePart;

  const descriptionLines = [
    b.clientName ? `Cliente: ${b.clientName}` : null,
    b.clientPhone ? `Teléfono: ${b.clientPhone}` : null,
    b.notes ? `Notas: ${b.notes}` : null,
    "Agendado con BelliSync",
  ].filter(Boolean);

  return {
    summary,
    description: descriptionLines.join("\n"),
    start: { dateTime: b.startAt.toISOString(), timeZone: b.tz },
    end: { dateTime: b.endAt.toISOString(), timeZone: b.tz },
    extendedProperties: { private: { vitalsyncBookingId: b.id } },
  };
}

async function getStaffSettings(staffId: string): Promise<StaffGoogle | null> {
  const row = await db.query.staffGoogleSettings.findFirst({
    where: eq(staffGoogleSettings.staffId, staffId),
  });
  return row ?? null;
}

async function apiRequest(
  token: string,
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  const res = await fetch(`${CALENDAR_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json =
    res.status === 204
      ? {}
      : ((await res.json().catch(() => ({}))) as Record<string, unknown>);
  return { ok: res.ok, status: res.status, json };
}

/** Crea el evento en el calendario del profesional y guarda googleEventId. */
export async function syncBookingCreated(bookingId: string): Promise<void> {
  try {
    const b = await loadBooking(bookingId);
    if (!b) return;
    const settings = await getStaffSettings(b.staffId);
    if (!settings || !isCalendarConnected(settings) || !settings.syncEnabled) return;
    const token = await getValidAccessToken(settings);
    if (!token) return;

    const calId = encodeURIComponent(settings.calendarId || "primary");
    const { ok, json, status } = await apiRequest(
      token,
      "POST",
      `/calendars/${calId}/events`,
      buildEventPayload(b),
    );
    if (!ok) {
      console.error("[gcal] create event failed:", status, json);
      return;
    }
    const eventId = typeof json.id === "string" ? json.id : null;
    if (eventId) {
      await db
        .update(bookings)
        .set({ googleEventId: eventId })
        .where(
          and(eq(bookings.id, bookingId), eq(bookings.tenantId, b.tenantId)),
        );
    }
  } catch (err) {
    console.error("[gcal] syncBookingCreated failed:", err);
  }
}

/**
 * Sincroniza una cita movida. Si cambió de profesional, borra el evento del
 * calendario anterior y lo crea en el nuevo; si solo cambió la hora, PATCH.
 */
export async function syncBookingMoved(
  bookingId: string,
  previousStaffId: string,
): Promise<void> {
  try {
    const b = await loadBooking(bookingId);
    if (!b) return;

    const staffChanged = b.staffId !== previousStaffId;

    if (staffChanged && b.googleEventId) {
      // Borrar el evento del calendario del profesional anterior.
      const prev = await getStaffSettings(previousStaffId);
      if (prev && isCalendarConnected(prev)) {
        const token = await getValidAccessToken(prev);
        if (token) {
          const calId = encodeURIComponent(prev.calendarId || "primary");
          await apiRequest(
            token,
            "DELETE",
            `/calendars/${calId}/events/${encodeURIComponent(b.googleEventId)}`,
          );
        }
      }
      await db
        .update(bookings)
        .set({ googleEventId: null })
        .where(eq(bookings.id, bookingId));
      // Crear en el calendario del nuevo profesional.
      await syncBookingCreated(bookingId);
      return;
    }

    const settings = await getStaffSettings(b.staffId);
    if (!settings || !isCalendarConnected(settings) || !settings.syncEnabled) return;
    const token = await getValidAccessToken(settings);
    if (!token) return;
    const calId = encodeURIComponent(settings.calendarId || "primary");

    if (!b.googleEventId) {
      // No existía evento (se conectó después de crear la cita) → crearlo.
      await syncBookingCreated(bookingId);
      return;
    }

    const { ok, status, json } = await apiRequest(
      token,
      "PATCH",
      `/calendars/${calId}/events/${encodeURIComponent(b.googleEventId)}`,
      buildEventPayload(b),
    );
    if (!ok) {
      // Evento borrado manualmente en Google → recrear.
      if (status === 404 || status === 410) {
        await db
          .update(bookings)
          .set({ googleEventId: null })
          .where(eq(bookings.id, bookingId));
        await syncBookingCreated(bookingId);
        return;
      }
      console.error("[gcal] patch event failed:", status, json);
    }
  } catch (err) {
    console.error("[gcal] syncBookingMoved failed:", err);
  }
}

/** Borra el evento del calendario (cita cancelada o no asistió). */
export async function syncBookingCancelled(bookingId: string): Promise<void> {
  try {
    const b = await loadBooking(bookingId);
    if (!b || !b.googleEventId) return;
    const settings = await getStaffSettings(b.staffId);
    if (!settings || !isCalendarConnected(settings)) return;
    const token = await getValidAccessToken(settings);
    if (!token) return;

    const calId = encodeURIComponent(settings.calendarId || "primary");
    const { ok, status } = await apiRequest(
      token,
      "DELETE",
      `/calendars/${calId}/events/${encodeURIComponent(b.googleEventId)}`,
    );
    if (ok || status === 404 || status === 410) {
      await db
        .update(bookings)
        .set({ googleEventId: null })
        .where(eq(bookings.id, bookingId));
    }
  } catch (err) {
    console.error("[gcal] syncBookingCancelled failed:", err);
  }
}
