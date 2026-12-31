import "server-only";
import { db, bookings, bookingServices, services, staff, clients } from "@vitalsync/db";
import { and, eq, or, gte, ne } from "drizzle-orm";
import { DEFAULT_BUSINESS_TZ } from "@/lib/booking/timezone";

export interface MyBooking {
  bookingId: string;
  serviceName: string;
  staffName: string;
  startIso: string;
  startFormatted: string;
  status: string;
}

function formatStart(iso: Date, tz: string): string {
  return iso.toLocaleString("es-CO", {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export async function listMyBookings(params: {
  tenantId: string;
  clientPhone: string; // JID del cliente
  tz?: string;
}): Promise<MyBooking[] | { error: string }> {
  const { tenantId, clientPhone, tz = DEFAULT_BUSINESS_TZ } = params;

  const jidDigits = clientPhone.split("@")[0]!.replace(/\D/g, "");

  const client = await db.query.clients.findFirst({
    where: and(
      eq(clients.tenantId, tenantId),
      or(eq(clients.phone, jidDigits), eq(clients.phone, clientPhone)),
    ),
    columns: { id: true },
  });

  if (!client) {
    return { error: "No encontramos una cuenta asociada a tu número. ¿Quieres agendar una cita nueva?" };
  }

  // Citas próximas (hasta 90 días) y recientes (últimas 2 semanas) no canceladas
  const since = new Date(Date.now() - 14 * 24 * 3_600_000);

  const rows = await db
    .select({
      bookingId: bookings.id,
      startAt: bookings.startAt,
      status: bookings.status,
      staffName: staff.name,
      serviceName: services.name,
    })
    .from(bookings)
    .innerJoin(staff, eq(staff.id, bookings.staffId))
    .innerJoin(bookingServices, eq(bookingServices.bookingId, bookings.id))
    .innerJoin(services, eq(services.id, bookingServices.serviceId))
    .where(
      and(
        eq(bookings.tenantId, tenantId),
        eq(bookings.clientId, client.id),
        ne(bookings.status, "cancelled"),
        gte(bookings.startAt, since),
      ),
    )
    .orderBy(bookings.startAt)
    .limit(10);

  if (rows.length === 0) {
    return { error: "No tienes citas próximas registradas." };
  }

  // Deduplicate by bookingId (join can produce multiple rows per booking)
  const seen = new Set<string>();
  const result: MyBooking[] = [];
  for (const r of rows) {
    if (seen.has(r.bookingId)) continue;
    seen.add(r.bookingId);
    result.push({
      bookingId: r.bookingId,
      serviceName: r.serviceName ?? "Servicio",
      staffName: r.staffName,
      startIso: r.startAt.toISOString(),
      startFormatted: formatStart(r.startAt, tz),
      status: r.status,
    });
  }
  return result;
}

export const listMyBookingsTool = {
  name: "list_my_bookings" as const,
  description:
    "Lista las citas próximas y recientes del cliente que está escribiendo. Llámalo cuando el cliente quiera cancelar, reagendar o consultar sus citas. No necesita parámetros del cliente — se identifican automáticamente por su número de WhatsApp.",
  input_schema: {
    type: "object" as const,
    properties: {},
    required: [],
  },
};
