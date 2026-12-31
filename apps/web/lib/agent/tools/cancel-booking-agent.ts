import "server-only";
import { db, bookings, bookingServices, bookingStatusLog, clients, services } from "@vitalsync/db";
import { and, eq, or } from "drizzle-orm";
import { cancelReminders } from "@/lib/queues/reminders";

const CANCEL_HOURS_LIMIT = 5;

export async function cancelBookingAgent(params: {
  tenantId: string;
  bookingId: string;
  clientPhone: string; // JID — verificación de propiedad server-side
}): Promise<{ success: true; serviceName: string; startFormatted: string } | { error: string }> {
  const { tenantId, bookingId, clientPhone } = params;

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
    columns: { id: true, clientId: true, status: true, startAt: true },
  });

  if (!booking) return { error: "Cita no encontrada." };
  if (booking.clientId !== client.id) return { error: "Esta cita no está asociada a tu número." };
  if (booking.status === "cancelled") return { error: "La cita ya estaba cancelada." };
  if (booking.status === "completed" || booking.status === "no_show") {
    return { error: "No se puede cancelar una cita que ya fue completada." };
  }

  const hoursUntil = (booking.startAt.getTime() - Date.now()) / 3_600_000;
  if (hoursUntil < CANCEL_HOURS_LIMIT) {
    return { error: `Las cancelaciones solo se permiten hasta ${CANCEL_HOURS_LIMIT} horas antes de la cita. Comunícate directamente con nosotros.` };
  }

  // Fetch service name for the confirmation message
  const [bsvc] = await db
    .select({ name: services.name })
    .from(bookingServices)
    .innerJoin(services, eq(services.id, bookingServices.serviceId))
    .where(eq(bookingServices.bookingId, bookingId))
    .limit(1);

  await db
    .update(bookings)
    .set({ status: "cancelled" })
    .where(and(eq(bookings.id, bookingId), eq(bookings.tenantId, tenantId)));

  await db.insert(bookingStatusLog).values({
    bookingId,
    fromStatus: booking.status,
    toStatus: "cancelled",
    reason: "Cancelada por el cliente vía WhatsApp",
  });

  await cancelReminders(bookingId).catch(
    (err) => console.error("[reminders] cancel failed:", err),
  );

  const startFormatted = booking.startAt.toLocaleString("es-CO", {
    timeZone: "America/Bogota",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  return { success: true, serviceName: bsvc?.name ?? "tu cita", startFormatted };
}

export const cancelBookingAgentTool = {
  name: "cancel_booking" as const,
  description:
    "Cancela una cita del cliente. Llama primero list_my_bookings para mostrar sus citas y obtener el booking_id. Solo permite cancelar si faltan más de 5 horas.",
  input_schema: {
    type: "object" as const,
    properties: {
      booking_id: {
        type: "string",
        description: "UUID de la cita a cancelar (obtenido de list_my_bookings)",
      },
    },
    required: ["booking_id"],
  },
};
