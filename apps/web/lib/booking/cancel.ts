"use server";

import { revalidatePath } from "next/cache";
import { db, bookings, bookingStatusLog } from "@vitalsync/db";
import { eq, and } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { cancelReminders } from "@/lib/queues/reminders";
import { logAudit } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export async function cancelBooking(bookingId: string, reason: string) {
  const ctx = await requireActiveMembership();
  if (!ctx) return { error: "No tenant context" };

  const booking = await db.query.bookings.findFirst({
    where: and(eq(bookings.id, bookingId), eq(bookings.tenantId, ctx.tenantId)),
  });
  if (!booking) return { error: "Booking not found" };

  await db
    .update(bookings)
    .set({ status: "cancelled" })
    .where(and(eq(bookings.id, bookingId), eq(bookings.tenantId, ctx.tenantId)));

  await db.insert(bookingStatusLog).values({
    bookingId,
    fromStatus: booking.status,
    toStatus: "cancelled",
    reason,
  });

  const session = await auth.api.getSession({ headers: await headers() });
  await logAudit({
    tenantId: ctx.tenantId,
    userId: session?.user?.id,
    action: "cancel",
    entityType: "booking",
    entityId: bookingId,
    before: { status: booking.status },
    after: { status: "cancelled", reason },
  });

  await cancelReminders(bookingId).catch(
    (err) => console.error("[reminders] Failed to cancel:", err),
  );

  // ── Google Calendar: borrar el evento (fire-and-forget) ──────────────────
  {
    const { syncBookingCancelled } = await import("@/lib/google-calendar");
    syncBookingCancelled(bookingId).catch((err) =>
      console.error("[gcal] cancel sync failed:", err),
    );
  }

  revalidatePath("/calendar");
  return { success: true };
}
