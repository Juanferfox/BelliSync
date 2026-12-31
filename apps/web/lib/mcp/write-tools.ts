import "server-only";
import { z } from "zod";
import {
  db,
  bookings,
  bookingServices,
  bookingStatusLog,
  services,
  staff,
  locations,
  clients,
} from "@vitalsync/db";
import { and, eq, sql, inArray } from "drizzle-orm";
import { createBookingCore } from "@/lib/booking/create-core";
import { cancelReminders, scheduleReminders } from "@/lib/queues/reminders";

/**
 * Tools de escritura del MCP (Fase 3). Escritura ACOTADA y reversible:
 * agendar, cancelar, reagendar citas y crear clientes. La validación de
 * pertenencia es por `booking.tenantId === tenant del token` (NUNCA por JID,
 * como el bot de WhatsApp): aquí el actor es staff/owner, no el cliente final.
 *
 * PROHIBIDO en v1: POS, cobros, gastos, borrados.
 */

const ISO = z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}T/));

// ── create_booking ──────────────────────────────────────────────────────────
export const CreateBookingMcpInput = z.object({
  service_id: z.string().uuid(),
  staff_id: z.string().uuid(),
  start_at: ISO.describe("Fecha/hora ISO UTC del slot (de check_availability)."),
  client_id: z.string().uuid(),
  location_id: z.string().uuid().optional(),
  notes: z.string().max(1000).optional(),
});

export async function createBookingMcp(
  tenantId: string,
  params: z.infer<typeof CreateBookingMcpInput>,
): Promise<{ bookingId: string; idempotent: boolean } | { error: string }> {
  const startAt = new Date(params.start_at);
  if (Number.isNaN(startAt.getTime())) return { error: "start_at inválido" };

  // Idempotencia: misma cita (tenant+cliente+servicio+inicio) no se duplica,
  // evitando doble agenda y spam de recordatorios.
  const dup = await db
    .select({ id: bookings.id })
    .from(bookings)
    .innerJoin(bookingServices, eq(bookingServices.bookingId, bookings.id))
    .where(
      and(
        eq(bookings.tenantId, tenantId),
        eq(bookings.clientId, params.client_id),
        eq(bookings.startAt, startAt),
        eq(bookingServices.serviceId, params.service_id),
        inArray(bookings.status, ["pending", "confirmed", "in_progress"]),
      ),
    )
    .limit(1);
  if (dup[0]) return { bookingId: dup[0].id, idempotent: true };

  // Sede: la del slot → la del staff → primera activa.
  const [member] = await db
    .select({ locationId: staff.locationId })
    .from(staff)
    .where(and(eq(staff.id, params.staff_id), eq(staff.tenantId, tenantId)));
  if (!member) return { error: "Profesional no encontrado" };

  let locationId = params.location_id || member.locationId || null;
  if (!locationId) {
    const [loc] = await db
      .select({ id: locations.id })
      .from(locations)
      .where(and(eq(locations.tenantId, tenantId), eq(locations.isActive, true)))
      .limit(1);
    if (!loc) return { error: "El negocio no tiene una sede configurada" };
    locationId = loc.id;
  }

  const res = await createBookingCore({
    tenantId,
    clientId: params.client_id,
    staffId: params.staff_id,
    locationId,
    startAt: startAt.toISOString(),
    serviceIds: [params.service_id],
    notes: params.notes ?? null,
  });
  if ("error" in res) return { error: res.error };
  return { bookingId: res.bookingId, idempotent: false };
}

// ── cancel_booking ──────────────────────────────────────────────────────────
export const CancelBookingMcpInput = z.object({
  booking_id: z.string().uuid(),
  reason: z.string().max(500).optional(),
});

export async function cancelBookingMcp(
  tenantId: string,
  userId: string,
  params: z.infer<typeof CancelBookingMcpInput>,
): Promise<{ success: true } | { error: string }> {
  const booking = await db.query.bookings.findFirst({
    where: and(eq(bookings.id, params.booking_id), eq(bookings.tenantId, tenantId)),
    columns: { id: true, status: true },
  });
  if (!booking) return { error: "Cita no encontrada" };
  if (booking.status === "cancelled") return { error: "La cita ya estaba cancelada" };
  if (booking.status === "completed" || booking.status === "no_show") {
    return { error: "No se puede cancelar una cita ya completada" };
  }

  await db
    .update(bookings)
    .set({ status: "cancelled" })
    .where(and(eq(bookings.id, params.booking_id), eq(bookings.tenantId, tenantId)));

  await db.insert(bookingStatusLog).values({
    bookingId: params.booking_id,
    fromStatus: booking.status,
    toStatus: "cancelled",
    reason: params.reason ?? `Cancelada vía MCP por ${userId}`,
  });

  await cancelReminders(params.booking_id).catch((e) => console.error("[mcp] cancelReminders:", e));
  return { success: true };
}

// ── reschedule_booking ──────────────────────────────────────────────────────
export const RescheduleBookingMcpInput = z.object({
  booking_id: z.string().uuid(),
  new_start_at: ISO.describe("Nuevo inicio ISO UTC (slot de check_availability)."),
});

export async function rescheduleBookingMcp(
  tenantId: string,
  params: z.infer<typeof RescheduleBookingMcpInput>,
): Promise<{ success: true; newStartIso: string } | { error: string }> {
  const newStart = new Date(params.new_start_at);
  if (Number.isNaN(newStart.getTime())) return { error: "new_start_at inválido" };

  const booking = await db.query.bookings.findFirst({
    where: and(eq(bookings.id, params.booking_id), eq(bookings.tenantId, tenantId)),
    columns: { id: true, status: true, startAt: true, endAt: true },
  });
  if (!booking) return { error: "Cita no encontrada" };
  if (booking.status === "cancelled") return { error: "La cita fue cancelada; agenda una nueva" };
  if (booking.status === "completed" || booking.status === "no_show") {
    return { error: "No se puede reagendar una cita ya completada" };
  }

  const duration = booking.endAt.getTime() - booking.startAt.getTime();
  const newEnd = new Date(newStart.getTime() + duration);

  await db
    .update(bookings)
    .set({ startAt: newStart, endAt: newEnd })
    .where(and(eq(bookings.id, params.booking_id), eq(bookings.tenantId, tenantId)));

  // Reubica los recursos asociados con el mismo desfase temporal.
  const offsetMs = newStart.getTime() - booking.startAt.getTime();
  await db.execute(
    sql`UPDATE booking_resources
        SET start_at = start_at + ${`${offsetMs} milliseconds`}::interval,
            end_at = end_at + ${`${offsetMs} milliseconds`}::interval
        WHERE booking_id = ${params.booking_id}`,
  );

  await db.insert(bookingStatusLog).values({
    bookingId: params.booking_id,
    fromStatus: booking.status,
    toStatus: booking.status,
    reason: "Reagendada vía MCP",
  });

  await cancelReminders(params.booking_id).catch((e) => console.error("[mcp] cancelReminders:", e));
  await scheduleReminders(tenantId, params.booking_id, newStart).catch((e) =>
    console.error("[mcp] scheduleReminders:", e),
  );

  return { success: true, newStartIso: newStart.toISOString() };
}

// ── create_client (dedup por teléfono) ──────────────────────────────────────
export const CreateClientMcpInput = z.object({
  name: z.string().min(1).max(255),
  phone: z.string().min(7).max(50),
  email: z.string().email().optional(),
});

export async function createClientMcp(
  tenantId: string,
  params: z.infer<typeof CreateClientMcpInput>,
): Promise<{ clientId: string; created: boolean } | { error: string }> {
  const digits = params.phone.replace(/\D/g, "");
  if (digits.length < 7) return { error: "Teléfono inválido" };

  const existing = await db.query.clients.findFirst({
    where: and(eq(clients.tenantId, tenantId), eq(clients.phone, digits)),
    columns: { id: true },
  });
  if (existing) return { clientId: existing.id, created: false };

  const [created] = await db
    .insert(clients)
    .values({
      tenantId,
      name: params.name.trim(),
      phone: digits,
      email: params.email ?? null,
      firstVisitAt: new Date(),
    })
    .returning({ id: clients.id });

  return { clientId: created!.id, created: true };
}
