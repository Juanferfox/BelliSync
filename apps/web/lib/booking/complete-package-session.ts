import "server-only";
import { db, clientPackageSessions, clientPackages } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";

type BookingTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** La sesión solo se realiza cuando la cita se completa; nunca al reservarla. */
export async function completePackageSessionsForBooking(tx: BookingTransaction, tenantId: string, bookingId: string) {
  const linked = await tx.select({ id: clientPackageSessions.id, packageId: clientPackages.id })
    .from(clientPackageSessions)
    .innerJoin(clientPackages, eq(clientPackages.id, clientPackageSessions.clientPackageId))
    .where(and(eq(clientPackageSessions.bookingId, bookingId), eq(clientPackages.tenantId, tenantId), eq(clientPackageSessions.status, "pending")))
    .for("update", { of: clientPackages });
  for (const session of linked) {
    await tx.update(clientPackageSessions).set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
      .where(eq(clientPackageSessions.id, session.id));
    const remaining = await tx.query.clientPackageSessions.findFirst({
      where: and(eq(clientPackageSessions.clientPackageId, session.packageId), eq(clientPackageSessions.status, "pending")),
      columns: { id: true },
    });
    if (!remaining) await tx.update(clientPackages).set({ status: "completed", updatedAt: new Date() })
      .where(and(eq(clientPackages.id, session.packageId), eq(clientPackages.tenantId, tenantId), eq(clientPackages.status, "active")));
  }
}
