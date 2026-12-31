"use server";

import { requireActiveMembership } from "@/lib/require-membership";
import { revalidatePath } from "next/cache";
import { db, bookings, bookingServices, bookingStatusLog, commissions } from "@vitalsync/db";
import { eq, and } from "drizzle-orm";
import { logAudit } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export async function closeBooking(
  bookingId: string,
  status: "completed" | "no_show",
  /** Cantidades reales de insumo capturadas al cerrar. Sin esto se aplica la
   *  receta del servicio, como antes. */
  supplyOverrides?: { supplyId: string; qty: number }[] | null,
) {
  // Exige sesión con membresía en el tenant (antes solo resolvía el tenant
  // por subdominio y cualquiera podía cerrar citas).
  const ctx = await requireActiveMembership();
  if (!ctx) return { error: "No autorizado" };

  const booking = await db.query.bookings.findFirst({
    where: and(eq(bookings.id, bookingId), eq(bookings.tenantId, ctx.tenantId)),
  });
  if (!booking) return { error: "Booking not found" };

  await db.transaction(async (tx) => {
    await tx
      .update(bookings)
      .set({ status })
      .where(and(eq(bookings.id, bookingId), eq(bookings.tenantId, ctx.tenantId)));

    await tx.insert(bookingStatusLog).values({
      bookingId,
      fromStatus: booking.status,
      toStatus: status,
    });

    if (status === "completed") {
      const { completePackageSessionsForBooking } = await import("./complete-package-session");
      await completePackageSessionsForBooking(tx, ctx.tenantId, bookingId);
    }

    // When completed, materialize commission records from the pre-calculated
    // commissionCents stored on each booking service line.
    if (status === "completed" && booking.staffId) {
      const services = await tx
        .select({
          id: bookingServices.id,
          commissionCents: bookingServices.commissionCents,
        })
        .from(bookingServices)
        .where(eq(bookingServices.bookingId, bookingId));

      const nonZero = services.filter((s) => s.commissionCents > 0);
      if (nonZero.length > 0) {
        await tx.insert(commissions).values(
          nonZero.map((s) => ({
            tenantId: ctx.tenantId,
            staffId: booking.staffId!,
            sourceType: "booking_service" as const,
            sourceId: s.id,
            amountCents: s.commissionCents,
            status: "pending" as const,
          })),
        );
      }
    }
  });

  const session = await auth.api.getSession({ headers: await headers() });
  await logAudit({
    tenantId: ctx.tenantId,
    userId: session?.user?.id,
    action: status,
    entityType: "booking",
    entityId: bookingId,
    before: { status: booking.status },
    after: { status },
  });

  // ── Insumos: descuento automático al completar (fire-and-forget) ─────────
  if (status === "completed") {
    const { consumeSuppliesForBooking } = await import("@/lib/supplies-consumption");
    consumeSuppliesForBooking(bookingId, supplyOverrides ?? null).catch((err) =>
      console.error("[supplies] close consumption failed:", err),
    );
  }

  revalidatePath("/calendar");
  revalidatePath("/clients");
  if (booking.clientId) revalidatePath(`/clients/${booking.clientId}`);
  return { success: true };
}
