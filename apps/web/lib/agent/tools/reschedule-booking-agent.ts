import "server-only";
import { db, bookings, bookingServices, bookingStatusLog, clients, services } from "@vitalsync/db";
import { and, eq, or } from "drizzle-orm";
import { scheduleReminders, cancelReminders } from "@/lib/queues/reminders";

import { bookingStartError } from "../clock";

const RESCHEDULE_HOURS_LIMIT = 5;

export async function rescheduleBookingAgent(params: {
  tenantId: string;
  bookingId: string;
  newStartAt: string; // ISO UTC del nuevo slot (de check_availability)
  clientPhone: string; // JID — verificación de propiedad server-side
  tz: string;
}): Promise<{ success: true; serviceName: string; newStartFormatted: string } | { error: string }> {
  const { tenantId, bookingId, newStartAt, clientPhone, tz } = params;
  const startError = bookingStartError(newStartAt);
  if (startError) return { error: startError };

  const jidDigits = clientPhone.split("@")[0]!.replace(/\D/g, "");

  const client = await db.query.clients.findFirst({
    where: and(
      eq(clients.tenantId, tenantId),
      or(eq(clients.phone, jidDigits), eq(clients.phone, clientPhone)),
    ),
    columns: { id: true },
  });

  if (!client) return { error: "No encontramos tu cuenta. Escríbenos para que te ayudemos." };

  const booking = await db.query.bookings.findFirst({
    where: and(eq(bookings.id, bookingId), eq(bookings.tenantId, tenantId)),
    columns: { id: true, clientId: true, status: true, startAt: true, staffId: true, locationId: true },
    with: {
      services: { columns: { durationMinutes: true }, limit: 1 },
    },
  });

  if (!booking) return { error: "Cita no encontrada." };
  if (booking.clientId !== client.id) return { error: "Esta cita no está asociada a tu número." };
  if (booking.status === "cancelled") return { error: "La cita ya fue cancelada. Agendemos una nueva." };
  if (booking.status === "completed" || booking.status === "no_show") {
    return { error: "No se puede reagendar una cita que ya fue completada." };
  }

  const hoursUntil = (booking.startAt.getTime() - Date.now()) / 3_600_000;
  if (hoursUntil < RESCHEDULE_HOURS_LIMIT) {
    return { error: `Solo se puede reagendar hasta ${RESCHEDULE_HOURS_LIMIT} horas antes. Comunícate directamente con nosotros.` };
  }

  const durationMinutes = booking.services?.[0]?.durationMinutes ?? 60;
  const newStart = new Date(newStartAt);
  const newEnd = new Date(newStart.getTime() + durationMinutes * 60_000);

  await db
    .update(bookings)
    .set({ startAt: newStart, endAt: newEnd })
    .where(and(eq(bookings.id, bookingId), eq(bookings.tenantId, tenantId)));

  await db.insert(bookingStatusLog).values({
    bookingId,
    fromStatus: booking.status,
    toStatus: booking.status,
    reason: `Reagendada por el cliente vía WhatsApp: ${booking.startAt.toISOString()} → ${newStart.toISOString()}`,
  });

  // Re-schedule reminders for the new time
  await cancelReminders(bookingId).catch(() => undefined);
  await scheduleReminders(tenantId, bookingId, newStart).catch(
    (err) => console.error("[reminders] reschedule failed:", err),
  );

  const [bsvc] = await db
    .select({ name: services.name })
    .from(bookingServices)
    .innerJoin(services, eq(services.id, bookingServices.serviceId))
    .where(eq(bookingServices.bookingId, bookingId))
    .limit(1);

  const newStartFormatted = newStart.toLocaleString("es-CO", {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  return { success: true, serviceName: bsvc?.name ?? "tu cita", newStartFormatted };
}

export const rescheduleBookingAgentTool = {
  name: "reschedule_booking" as const,
  description:
    "Reagenda una cita existente a un nuevo horario. Flujo: (1) list_my_bookings para ver citas del cliente, (2) check_availability para el nuevo slot, (3) reschedule_booking con booking_id y new_start_at del slot elegido. Solo permite reagendar si faltan más de 5 horas.",
  input_schema: {
    type: "object" as const,
    properties: {
      booking_id: {
        type: "string",
        description: "UUID de la cita a reagendar (obtenido de list_my_bookings)",
      },
      new_start_at: {
        type: "string",
        description: "ISO UTC del nuevo horario (el campo [iso:...] del slot elegido en check_availability)",
      },
    },
    required: ["booking_id", "new_start_at"],
  },
};
