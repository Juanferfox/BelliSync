import { db, availabilityRules, timeOff, bookings } from "@vitalsync/db";
import { eq, and, lt, gt, ne } from "drizzle-orm";
import { DEFAULT_BUSINESS_TZ, dayOfWeekInTz, localToUtc } from "./timezone";

/**
 * Returns ISO strings of available slot start times for a given staff/service/date.
 * Slots are generated every 30 minutes within availability windows. The end time
 * of each slot is `slotStart + durationMinutes`, so the full service window is
 * checked for conflicts (not just the 30-min increment).
 *
 * `date` es "YYYY-MM-DD" en la zona horaria del negocio. Los slots devueltos
 * son ISO UTC; el frontend los formatea a la TZ del browser para mostrarlos.
 */
export async function getAvailableSlots(
  tenantId: string,
  serviceId: string,
  staffId: string,
  date: string,
  durationMinutes: number,
  tz: string = DEFAULT_BUSINESS_TZ,
): Promise<string[]> {
  // Día = [00:00, 24:00) en la zona horaria del negocio, convertido a UTC.
  const dayStart = localToUtc(date, "00:00", tz);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const dayOfWeek = dayOfWeekInTz(date, tz);

  // Availability rules for this staff on this weekday
  const rules = await db
    .select()
    .from(availabilityRules)
    .where(
      and(
        eq(availabilityRules.tenantId, tenantId),
        eq(availabilityRules.staffId, staffId),
        eq(availabilityRules.dayOfWeek, dayOfWeek),
      ),
    );

  if (rules.length === 0) return [];

  // Time off periods that overlap this day
  const timeOffs = await db
    .select()
    .from(timeOff)
    .where(
      and(
        eq(timeOff.tenantId, tenantId),
        eq(timeOff.staffId, staffId),
        lt(timeOff.startAt, dayEnd),
        gt(timeOff.endAt, dayStart),
      ),
    );

  // Existing non-cancelled bookings that overlap this day
  const existingBookings = await db
    .select({ startAt: bookings.startAt, endAt: bookings.endAt })
    .from(bookings)
    .where(
      and(
        eq(bookings.tenantId, tenantId),
        eq(bookings.staffId, staffId),
        ne(bookings.status, "cancelled"),
        lt(bookings.startAt, dayEnd),
        gt(bookings.endAt, dayStart),
      ),
    );

  const slots: string[] = [];

  for (const rule of rules) {
    const [startH, startM] = rule.startTime.split(":").map(Number) as [number, number];
    const [endH, endM] = rule.endTime.split(":").map(Number) as [number, number];
    const ruleStartMins = startH * 60 + startM;
    const ruleEndMins = endH * 60 + endM;
    // Hora límite del día como instante UTC (proviene de "HH:MM" hora local).
    const ruleEndUtc = localToUtc(
      date,
      `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`,
      tz,
    );

    // Iterate in 30-min increments; check the full service window for conflicts
    for (let mins = ruleStartMins; mins < ruleEndMins; mins += 30) {
      const hh = Math.floor(mins / 60);
      const mm = mins % 60;
      // "HH:MM" hora local del negocio → instante UTC real.
      const slotStart = localToUtc(
        date,
        `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
        tz,
      );
      const slotEnd = new Date(slotStart.getTime() + durationMinutes * 60_000);

      // Slot must end within the availability window
      if (slotEnd.getTime() > ruleEndUtc.getTime()) break;

      // Skip if overlaps any time off
      const blockedByTimeOff = timeOffs.some((t) => slotStart < t.endAt && slotEnd > t.startAt);
      if (blockedByTimeOff) continue;

      // Skip if overlaps an existing booking
      const blockedByBooking = existingBookings.some(
        (b) => slotStart < b.endAt && slotEnd > b.startAt,
      );
      if (blockedByBooking) continue;

      slots.push(slotStart.toISOString());
    }
  }

  return slots;
}
