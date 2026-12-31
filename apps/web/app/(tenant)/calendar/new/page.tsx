import { db, bookings, clients, staff, locations, services } from "@vitalsync/db";
import { eq, and, isNull, asc } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Card } from "@/lib/primereact";
import { PageMain, FormField } from "@/components/prime/form-layout";
import { NewBookingForm } from "./new-booking-form";

export default async function NewBookingPage() {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const t = getT(await getLocale());

  const [clientList, staffList, locationList, serviceList] = await Promise.all([
    db.query.clients.findMany({
      where: eq(clients.tenantId, ctx.tenantId),
      columns: { id: true, name: true, phone: true },
      orderBy: (c, { asc }) => [asc(c.name)],
    }),
    db.query.staff.findMany({
      where: and(
        eq(staff.tenantId, ctx.tenantId),
        eq(staff.isActive, true),
        isNull(staff.deletedAt),
      ),
      columns: { id: true, name: true },
      orderBy: (s, { asc }) => [asc(s.name)],
    }),
    db.query.locations.findMany({
      where: and(
        eq(locations.tenantId, ctx.tenantId),
        eq(locations.isActive, true),
      ),
      columns: { id: true, name: true },
      orderBy: (l, { asc }) => [asc(l.name)],
    }),
    db.query.services.findMany({
      where: and(
        eq(services.tenantId, ctx.tenantId),
        eq(services.isActive, true),
      ),
      columns: { id: true, name: true, durationMinutes: true },
      orderBy: (s, { asc }) => [asc(s.name)],
    }),
  ]);

  return (
    <PageMain>
      <section className="w-full">
        <div className="mb-6">
          <h1 className="m-0 text-2xl font-extrabold text-900 md:text-3xl">
            Nueva cita
          </h1>
          <p className="m-0 mt-2 text-sm leading-6 text-color-secondary">
            Agenda manualmente una cita para un cliente.
          </p>
        </div>

        <Card
          className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)] backdrop-blur-xl"
          pt={{ body: { className: "p-0" }, content: { className: "p-0" } }}
        >
          <NewBookingForm
            clients={clientList}
            staffMembers={staffList}
            locationList={locationList}
            serviceList={serviceList}
          />
        </Card>
      </section>
    </PageMain>
  );
}
