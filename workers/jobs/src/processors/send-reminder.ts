import type { Job } from "bullmq";
import {
  withTenantContext,
  bookings, bookingServices, clients, services, tenants, tenantSubscriptions,
  clientPackageSessions, clientPackages, servicePackages, locations,
} from "@vitalsync/db";
import { and, eq } from "drizzle-orm";

/**
 * Planes con WhatsApp incluido (Plus+). Réplica mínima de
 * apps/web/lib/entitlements (el worker no puede importar de apps/web).
 * Incluye los IDs legacy del enum tenant_plan.
 */
const WHATSAPP_PLANS = new Set(["plus", "pro", "extra", "business", "enterprise"]);
import { sendEmail, sendWhatsAppText, reminder24hMessage, reminder2hMessage } from "@vitalsync/notifications";

interface ReminderJobData {
  tenantId: string;
  bookingId: string;
  type: "24h" | "2h";
}

export async function sendReminderProcessor(job: Job<ReminderJobData>): Promise<void> {
  const { tenantId, bookingId, type } = job.data;

  // Todas las queries deben correr dentro del contexto RLS del tenant.
  // Sin esto, FORCE ROW LEVEL SECURITY bloquea las lecturas y el processor
  // sale silenciosamente sin enviar nada.
  await withTenantContext(tenantId, async (tdb) => {
    const booking = await tdb.query.bookings.findFirst({
      where: eq(bookings.id, bookingId),
      columns: { id: true, clientId: true, startAt: true, status: true, tenantId: true, locationId: true },
    });

    if (!booking || ["cancelled", "completed", "no_show"].includes(booking.status)) return;
    if (booking.tenantId !== tenantId) return;

    const client = booking.clientId
      ? await tdb.query.clients.findFirst({
          where: eq(clients.id, booking.clientId),
          columns: { name: true, email: true, phone: true, country: true },
        })
      : null;

    if (!client?.phone && !client?.email) return;

    const tenant = await tdb.query.tenants.findFirst({
      where: eq(tenants.id, tenantId),
      columns: { name: true, slug: true },
    });

    const [bsvc] = await tdb
      .select({ serviceId: bookingServices.serviceId })
      .from(bookingServices)
      .where(eq(bookingServices.bookingId, bookingId))
      .limit(1);

    const svc = bsvc
      ? await tdb.query.services.findFirst({
          where: eq(services.id, bsvc.serviceId),
          columns: { name: true },
        })
      : null;

    const [packageSession] = await tdb.select({ packageName: servicePackages.name, sessionNumber: clientPackageSessions.sessionNumber })
      .from(clientPackageSessions)
      .innerJoin(clientPackages, eq(clientPackages.id, clientPackageSessions.clientPackageId))
      .innerJoin(servicePackages, eq(servicePackages.id, clientPackages.packageId))
      .where(and(eq(clientPackageSessions.bookingId, bookingId), eq(clientPackages.tenantId, tenantId), eq(clientPackages.clientId, booking.clientId!)));
    const location = await tdb.query.locations.findFirst({
      where: and(eq(locations.id, booking.locationId), eq(locations.tenantId, tenantId)),
      columns: { timezone: true },
    });
    const tz = location?.timezone || "America/Bogota";
    const bookingInfo = {
      businessName: tenant?.name ?? "BelliSync",
      clientName: client?.name ?? "Cliente",
      serviceName: svc?.name ?? "Cita",
      ...packageSession,
      date: booking.startAt.toLocaleDateString("es-CO", { timeZone: tz }),
      time: booking.startAt.toLocaleTimeString("es-CO", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: tz,
      }),
    };

    if (client?.email) {
      await sendEmail(tenantId, client.email, "booking_reminder", bookingInfo, bookingId);
    }

    if (client?.phone) {
      // Gate de plan: el recordatorio por WhatsApp es feature Plus+.
      // El email (arriba) se envía en todos los planes.
      const sub = await tdb.query.tenantSubscriptions.findFirst({
        where: eq(tenantSubscriptions.tenantId, tenantId),
        columns: { plan: true },
      });
      if (!sub || !WHATSAPP_PLANS.has(sub.plan)) return;

      const text =
        type === "24h"
          ? reminder24hMessage(bookingInfo)
          : reminder2hMessage(bookingInfo);
      await sendWhatsAppText(tenantId, client.phone, text, `reminder_${type}`, bookingId, tenant?.slug, client.country ?? undefined);
    }
  });
}
