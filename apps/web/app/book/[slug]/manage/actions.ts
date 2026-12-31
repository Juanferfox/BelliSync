"use server";

import { db, bookings, bookingStatusLog, services } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { verifyBookingTokenChecked } from "@/lib/booking/token";
import { getAvailableSlots } from "@/lib/booking/availability";
import { DEFAULT_BUSINESS_TZ } from "@/lib/booking/timezone";
import { getTenantCurrency, type CurrencyCode } from "@/lib/money";

export type BookingDetail = {
  id: string;
  status: string;
  startAt: string;
  endAt: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  locationId: string;
  locationName: string;
  locationSlug: string;
  staffId: string;
  staffName: string;
  serviceId: string;
  serviceName: string;
  priceCents: number;
  durationMinutes: number;
  currency: CurrencyCode;
};

const CANCEL_HOURS_LIMIT = 5;

export async function getBookingByToken(
  token: string,
): Promise<BookingDetail | { error: string }> {
  if (!token) return { error: "No se proporcionó un token" };

  const bookingId = await verifyBookingTokenChecked(token);
  if (!bookingId) return { error: "Enlace inválido o expirado" };

  const booking = await db.query.bookings.findFirst({
    where: eq(bookings.id, bookingId),
    with: {
      tenant: { columns: { id: true, name: true, slug: true, settings: true } },
      location: { columns: { id: true, name: true, slug: true } },
      staff: { columns: { id: true, name: true } },
      services: { columns: { serviceId: true, priceCents: true, durationMinutes: true }, limit: 1 },
    },
  });

  if (!booking) return { error: "Cita no encontrada" };

  const firstSvc = booking.services?.[0];
  let serviceName = "Servicio";
  if (firstSvc?.serviceId) {
    const svc = await db.query.services.findFirst({
      where: eq(services.id, firstSvc.serviceId),
      columns: { name: true },
    });
    serviceName = svc?.name ?? "Servicio";
  }

  return {
    id: booking.id,
    status: booking.status,
    startAt: booking.startAt.toISOString(),
    endAt: booking.endAt.toISOString(),
    tenantId: booking.tenant?.id ?? "",
    tenantName: booking.tenant?.name ?? "",
    tenantSlug: booking.tenant?.slug ?? "",
    locationId: booking.locationId ?? "",
    locationName: booking.location?.name ?? "",
    locationSlug: booking.location?.slug ?? "",
    staffId: booking.staffId ?? "",
    staffName: booking.staff?.name ?? "",
    serviceId: firstSvc?.serviceId ?? "",
    serviceName,
    priceCents: firstSvc?.priceCents ?? 0,
    durationMinutes: firstSvc?.durationMinutes ?? 0,
    currency: getTenantCurrency(booking.tenant?.settings),
  };
}

export async function getSlotsForReschedule(
  token: string,
  date: string,
): Promise<string[] | { error: string }> {
  const bookingId = await verifyBookingTokenChecked(token);
  if (!bookingId) return { error: "Enlace inválido" };

  const booking = await db.query.bookings.findFirst({
    where: eq(bookings.id, bookingId),
    columns: { tenantId: true, staffId: true },
    with: {
      services: { columns: { serviceId: true, durationMinutes: true }, limit: 1 },
    },
  });
  if (!booking) return { error: "Cita no encontrada" };

  const firstSvc = booking.services?.[0];
  if (!firstSvc) return { error: "Sin servicio asociado" };

  const slots = await getAvailableSlots(
    booking.tenantId,
    firstSvc.serviceId,
    booking.staffId ?? "",
    date,
    firstSvc.durationMinutes,
  );

  // Exclude the current booking's own slot
  return slots;
}

export async function rescheduleBooking(
  token: string,
  newStartAt: string,
): Promise<{ success: true } | { error: string }> {
  const bookingId = await verifyBookingTokenChecked(token);
  if (!bookingId) return { error: "Enlace inválido" };

  const booking = await db.query.bookings.findFirst({
    where: eq(bookings.id, bookingId),
    columns: { id: true, status: true, startAt: true, tenantId: true, staffId: true },
    with: {
      services: { columns: { durationMinutes: true, serviceId: true }, limit: 1 },
    },
  });

  if (!booking) return { error: "Cita no encontrada" };
  if (booking.status === "cancelled") return { error: "La cita ya fue cancelada" };
  if (booking.status === "completed" || booking.status === "no_show") {
    return { error: "No se puede reagendar una cita completada" };
  }

  const hoursUntil = (booking.startAt.getTime() - Date.now()) / 3_600_000;
  if (hoursUntil < CANCEL_HOURS_LIMIT) {
    return { error: `Solo se puede reagendar hasta ${CANCEL_HOURS_LIMIT} horas antes` };
  }

  const durationMinutes = booking.services?.[0]?.durationMinutes ?? 60;
  const newStart = new Date(newStartAt);
  if (Number.isNaN(newStart.getTime())) return { error: "Horario inválido" };
  const newEnd = new Date(newStart.getTime() + durationMinutes * 60_000);

  // El nuevo horario debe ser uno de los que ofrece la agenda del profesional
  // (horario laboral, ausencias y otras citas). Antes se aceptaba cualquiera.
  const serviceId = booking.services?.[0]?.serviceId;
  if (!serviceId || !booking.staffId) return { error: "No se puede reagendar esta cita" };
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: DEFAULT_BUSINESS_TZ }).format(newStart);
  const offered = await getAvailableSlots(booking.tenantId, serviceId, booking.staffId, ymd, durationMinutes);
  if (!offered.some((slot) => new Date(slot).getTime() === newStart.getTime())) {
    return { error: "Ese horario ya no está disponible. Elige otro." };
  }

  await db.update(bookings)
    .set({ startAt: newStart, endAt: newEnd })
    .where(eq(bookings.id, bookingId));

  await db.insert(bookingStatusLog).values({
    bookingId,
    fromStatus: booking.status,
    toStatus: booking.status,
    reason: `Reagendado de ${booking.startAt.toISOString()} a ${newStart.toISOString()}`,
  });

  return { success: true };
}

export async function cancelByClientToken(
  token: string,
): Promise<{ success: true } | { error: string }> {
  const bookingId = await verifyBookingTokenChecked(token);
  if (!bookingId) return { error: "Enlace inválido" };

  const booking = await db.query.bookings.findFirst({
    where: eq(bookings.id, bookingId),
    columns: { id: true, status: true, startAt: true },
  });

  if (!booking) return { error: "Cita no encontrada" };
  if (booking.status === "cancelled") return { error: "La cita ya fue cancelada" };
  if (booking.status === "completed" || booking.status === "no_show") {
    return { error: "No se puede cancelar una cita completada" };
  }

  const hoursUntil = (booking.startAt.getTime() - Date.now()) / 3_600_000;
  if (hoursUntil < CANCEL_HOURS_LIMIT) {
    return {
      error: `Las cancelaciones solo se permiten hasta ${CANCEL_HOURS_LIMIT} horas antes de la cita`,
    };
  }

  await db.update(bookings).set({ status: "cancelled" }).where(eq(bookings.id, bookingId));

  await db.insert(bookingStatusLog).values({
    bookingId,
    fromStatus: booking.status,
    toStatus: "cancelled",
    reason: "Cancelado por el cliente",
  });

  return { success: true };
}
