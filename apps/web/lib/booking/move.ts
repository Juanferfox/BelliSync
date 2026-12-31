"use server";

import { revalidatePath } from "next/cache";
import { db, bookings, bookingResources, bookingStatusLog } from "@vitalsync/db";
import { eq, and, sql } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { cancelReminders, scheduleReminders } from "@/lib/queues/reminders";

export async function moveBooking(bookingId: string, newStaffId: string, newStartAt: string) {
  const ctx = await requireActiveMembership();
  if (!ctx) return { error: "No tenant context" };

  const booking = await db.query.bookings.findFirst({
    where: and(eq(bookings.id, bookingId), eq(bookings.tenantId, ctx.tenantId)),
  });
  if (!booking) return { error: "Booking not found" };

  // Guard: cannot move a closed booking
  if (booking.status === "completed" || booking.status === "cancelled" || booking.status === "no_show") {
    return { error: `Cannot move a booking with status '${booking.status}'` };
  }

  const duration = booking.endAt.getTime() - booking.startAt.getTime();
  const newStart = new Date(newStartAt);
  const newEnd = new Date(newStart.getTime() + duration);

  await db
    .update(bookings)
    .set({ staffId: newStaffId, startAt: newStart, endAt: newEnd })
    .where(and(eq(bookings.id, bookingId), eq(bookings.tenantId, ctx.tenantId)));

  // Update resource times
  const offsetMs = newStart.getTime() - booking.startAt.getTime();
  const offsetInterval = `${offsetMs} milliseconds`;
  await db.execute(
    sql`UPDATE booking_resources
     SET start_at = start_at + ${offsetInterval}::interval,
         end_at = end_at + ${offsetInterval}::interval
     WHERE booking_id = ${bookingId}`,
  );

  await db.insert(bookingStatusLog).values({
    bookingId,
    fromStatus: booking.status,
    toStatus: booking.status,
    reason: `Moved to staff ${newStaffId}`,
  });

  // Reschedule reminders for the new start time (cancel old + enqueue new)
  await cancelReminders(bookingId).catch(
    (err) => console.error("[reminders] Failed to cancel old reminders:", err),
  );
  await scheduleReminders(booking.tenantId, bookingId, newStart).catch(
    (err) => console.error("[reminders] Failed to reschedule:", err),
  );

  // ── Google Calendar (fire-and-forget, nunca bloquea el movimiento) ───────
  {
    const { syncBookingMoved } = await import("@/lib/google-calendar");
    syncBookingMoved(bookingId, booking.staffId).catch((err) =>
      console.error("[gcal] move sync failed:", err),
    );
  }

  revalidatePath("/calendar");
  return { success: true };
}
