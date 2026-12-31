import "server-only";
import { db, clientPackages } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";
import { utcToLocalParts } from "@/lib/date-utils";
import { DEFAULT_BUSINESS_TZ } from "./timezone";

export type BookablePackageSession = {
  id: string; clientPackageId: string; packageName: string;
  serviceId: string; serviceName: string; durationMinutes: number;
  sessionNumber: number; totalSessions: number;
};

export async function listBookablePackageSessions(tenantId: string, clientId: string): Promise<BookablePackageSession[]> {
  const packages = await db.query.clientPackages.findMany({
    where: and(eq(clientPackages.tenantId, tenantId), eq(clientPackages.clientId, clientId), eq(clientPackages.status, "active")),
    with: {
      package: { columns: { name: true } },
      sessions: {
        with: { packageItem: { with: { service: true } }, booking: { columns: { status: true } } },
        orderBy: (session, { asc }) => [asc(session.sessionNumber)],
      },
    },
  });
  const today = utcToLocalParts(new Date(), DEFAULT_BUSINESS_TZ).ymd;
  return packages.flatMap((pkg) => {
    if (pkg.expiresAt && utcToLocalParts(pkg.expiresAt, DEFAULT_BUSINESS_TZ).ymd < today) return [];
    return pkg.sessions.flatMap((session) => {
      const service = session.packageItem?.service;
      if (session.status !== "pending" || !service || service.deletedAt) return [];
      if (session.bookingId && !["cancelled", "no_show"].includes(session.booking?.status ?? "")) return [];
      return [{
        id: session.id, clientPackageId: pkg.id, packageName: pkg.package?.name ?? "Paquete",
        serviceId: service.id, serviceName: service.name, durationMinutes: service.durationMinutes,
        sessionNumber: session.sessionNumber,
        totalSessions: pkg.sessions.filter((row) => row.packageItemId === session.packageItemId).length,
      }];
    });
  });
}
