"use server";

import { revalidatePath } from "next/cache";
import { db, bookings, bookingStatusLog, services, clients } from "@vitalsync/db";
import { eq, and, inArray, isNull, ne, lt, gt } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { cancelBooking } from "@/lib/booking/cancel";
import { createBooking } from "@/lib/booking/create";
import { createBookingCore } from "@/lib/booking/create-core";
import { getAvailableSlots } from "@/lib/booking/availability";
import { getLocationTimezone, localToUtc } from "@/lib/booking/timezone";

export { cancelBooking, createBooking };

/** Datos para el modal de cita rápida (clientes + servicios del tenant). */
export async function fetchBookingFormData(): Promise<
  | {
      clients: { id: string; name: string; phone: string | null }[];
      services: { id: string; name: string; durationMinutes: number }[];
    }
  | { error: string }
> {
  const ctx = await requireActiveMembership();
  if (!ctx) return { error: "Sin contexto de tenant" };

  const [clientList, serviceList] = await Promise.all([
    db.query.clients.findMany({
      where: eq(clients.tenantId, ctx.tenantId),
      columns: { id: true, name: true, phone: true },
      orderBy: (c, { asc }) => [asc(c.name)],
    }),
    db.query.services.findMany({
      where: and(
        eq(services.tenantId, ctx.tenantId),
        eq(services.isActive, true),
        isNull(services.deletedAt),
      ),
      columns: { id: true, name: true, durationMinutes: true },
      orderBy: (s, { asc }) => [asc(s.name)],
    }),
  ]);

  return { clients: clientList, services: serviceList };
}

/**
 * Crea una cita desde la grilla: recibe día + minutos en hora local de la
 * sede y hace la conversión a UTC en el servidor (nunca en el browser).
 */
export async function createBookingFromGrid(input: {
  clientId: string | null;
  staffId: string;
  locationId: string;
  serviceIds: string[];
  packageSessionId?: string | null;
  notes: string | null;
  dateYmd: string; // "YYYY-MM-DD" en TZ de la sede
  startMin: number; // minutos desde medianoche local
}): Promise<{ success: true; bookingId: string } | { error: string }> {
  const ctx = await requireActiveMembership();
  if (!ctx) return { error: "Sin contexto de tenant" };

  if (!input.staffId || !input.locationId || input.serviceIds.length === 0) {
    return { error: "Faltan datos de la cita" };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateYmd)) {
    return { error: "Fecha inválida" };
  }

  const tz = await getLocationTimezone(input.locationId);
  const h = String(Math.floor(input.startMin / 60)).padStart(2, "0");
  const m = String(input.startMin % 60).padStart(2, "0");
  const startAt = localToUtc(input.dateYmd, `${h}:${m}`, tz);

  const result = await createBookingCore({
    tenantId: ctx.tenantId,
    clientId: input.clientId,
    staffId: input.staffId,
    locationId: input.locationId,
    startAt: startAt.toISOString(),
    serviceIds: input.serviceIds,
    packageSessionId: input.packageSessionId,
    notes: input.notes,
  });

  if ("success" in result) {
    revalidatePath("/calendar");
    if (input.clientId) revalidatePath(`/clients/${input.clientId}`);
  }
  return result;
}

/**
 * Mueve una cita desde la grilla (drag & drop): recibe día + minutos en hora
 * local de la sede, valida solape con otras citas del profesional destino y
 * delega en moveBooking (que ya reprograma recordatorios y deja log).
 */
export async function moveBookingFromGrid(input: {
  bookingId: string;
  newStaffId: string;
  dateYmd: string;
  startMin: number;
  locationId: string;
}): Promise<{ success: true } | { error: string }> {
  const ctx = await requireActiveMembership();
  if (!ctx) return { error: "Sin contexto de tenant" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateYmd)) {
    return { error: "Fecha inválida" };
  }

  const booking = await db.query.bookings.findFirst({
    where: and(
      eq(bookings.id, input.bookingId),
      eq(bookings.tenantId, ctx.tenantId),
    ),
    columns: { id: true, startAt: true, endAt: true, status: true },
  });
  if (!booking) return { error: "Cita no encontrada" };

  const tz = await getLocationTimezone(input.locationId);
  const h = String(Math.floor(input.startMin / 60)).padStart(2, "0");
  const m = String(input.startMin % 60).padStart(2, "0");
  const newStart = localToUtc(input.dateYmd, `${h}:${m}`, tz);
  const duration = booking.endAt.getTime() - booking.startAt.getTime();
  const newEnd = new Date(newStart.getTime() + duration);

  // Validar solape con otras citas activas del profesional destino.
  const conflict = await db.query.bookings.findFirst({
    where: and(
      eq(bookings.tenantId, ctx.tenantId),
      eq(bookings.staffId, input.newStaffId),
      ne(bookings.id, input.bookingId),
      ne(bookings.status, "cancelled"),
      lt(bookings.startAt, newEnd),
      gt(bookings.endAt, newStart),
    ),
    columns: { id: true },
  });
  if (conflict) {
    return { error: "Ese horario se cruza con otra cita del profesional." };
  }

  const { moveBooking } = await import("@/lib/booking/move");
  const result = await moveBooking(
    input.bookingId,
    input.newStaffId,
    newStart.toISOString(),
  );
  if (result && "error" in result) return { error: String(result.error) };
  return { success: true };
}

export async function fetchAvailableSlots(
  staffId: string,
  locationId: string,
  serviceIds: string[],
  date: string, // "YYYY-MM-DD"
): Promise<{ slots: string[] } | { error: string }> {
  const ctx = await requireActiveMembership();
  if (!ctx) return { error: "Sin contexto de tenant" };

  if (!staffId || !locationId || serviceIds.length === 0 || !date) {
    return { slots: [] };
  }

  const svcRows = await db
    .select({ durationMinutes: services.durationMinutes })
    .from(services)
    .where(
      and(
        eq(services.tenantId, ctx.tenantId),
        inArray(services.id, serviceIds),
      ),
    );

  if (svcRows.length === 0) return { slots: [] };

  const totalDuration = svcRows.reduce((sum, s) => sum + s.durationMinutes, 0);
  const tz = await getLocationTimezone(locationId);

  // Use first serviceId as placeholder — getAvailableSlots checks the time window, not the specific service
  const slots = await getAvailableSlots(
    ctx.tenantId,
    serviceIds[0]!,
    staffId,
    date,
    totalDuration,
    tz,
  );

  return { slots };
}

export async function updateBookingStatus(
  bookingId: string,
  newStatus: string,
  /** Cantidades reales de insumo capturadas al completar. Opcional: sin esto
   *  se aplica la receta del servicio, como antes. */
  supplyOverrides?: { supplyId: string; qty: number }[] | null,
) {
  const ctx = await requireActiveMembership();
  if (!ctx) return { error: "No tenant context" };

  const booking = await db.query.bookings.findFirst({
    where: and(eq(bookings.id, bookingId), eq(bookings.tenantId, ctx.tenantId)),
  });
  if (!booking) return { error: "Cita no encontrada" };

  await db.transaction(async (tx) => {
    await tx.update(bookings).set({ status: newStatus as any })
      .where(and(eq(bookings.id, bookingId), eq(bookings.tenantId, ctx.tenantId)));
    await tx.insert(bookingStatusLog).values({ bookingId, fromStatus: booking.status, toStatus: newStatus as any });
    if (newStatus === "completed") {
      const { completePackageSessionsForBooking } = await import("@/lib/booking/complete-package-session");
      await completePackageSessionsForBooking(tx, ctx.tenantId, bookingId);
    }
  });

  // Si el cliente no asistió, el evento ya no aplica en Google Calendar.
  if (newStatus === "no_show") {
    const { syncBookingCancelled } = await import("@/lib/google-calendar");
    syncBookingCancelled(bookingId).catch((err) =>
      console.error("[gcal] no_show sync failed:", err),
    );
  }

  // Al completar, descontar insumos. Si vienen cantidades ajustadas desde el
  // diálogo, mandan esas; si no, se aplica la receta como siempre.
  if (newStatus === "completed") {
    const { consumeSuppliesForBooking } = await import("@/lib/supplies-consumption");
    consumeSuppliesForBooking(bookingId, supplyOverrides ?? null).catch((err) =>
      console.error("[supplies] consumption failed:", err),
    );
  }

  revalidatePath("/calendar");
  revalidatePath("/clients");
  if (booking.clientId) revalidatePath(`/clients/${booking.clientId}`);
  return { success: true };
}

export async function updateBookingNotes(bookingId: string, notes: string) {
  const ctx = await requireActiveMembership();
  if (!ctx) return { error: "No tenant context" };

  await db
    .update(bookings)
    .set({ notes: notes || null })
    .where(and(eq(bookings.id, bookingId), eq(bookings.tenantId, ctx.tenantId)));

  revalidatePath("/calendar");
  return { success: true };
}
