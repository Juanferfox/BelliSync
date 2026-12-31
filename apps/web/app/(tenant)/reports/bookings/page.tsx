import { db, bookings, staff, locations } from "@vitalsync/db";
import { and, eq, gte, lt } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import {
  PageMain,
  PageHeader,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";
import { ReportFilters } from "@/components/reports/report-filters";
import { ReportTable } from "@/components/reports/report-table";
import { StatCard } from "@/components/reports/stat-card";
import {
  BOOKING_STATUS_LABEL,
  fmtDateTime,
  parseReportRange,
} from "@/lib/reports";

export default async function BookingsReportPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    location?: string;
    staff?: string;
    status?: string;
  }>;
}) {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const sp = await searchParams;
  const range = parseReportRange(sp);

  const [staffList, locationList, rows] = await Promise.all([
    db.query.staff.findMany({
      where: eq(staff.tenantId, ctx.tenantId),
      columns: { id: true, name: true },
      orderBy: (s, { asc }) => [asc(s.name)],
    }),
    db.query.locations.findMany({
      where: eq(locations.tenantId, ctx.tenantId),
      columns: { id: true, name: true },
      orderBy: (l, { asc }) => [asc(l.name)],
    }),
    db.query.bookings.findMany({
      where: and(
        eq(bookings.tenantId, ctx.tenantId),
        gte(bookings.startAt, range.fromUtc),
        lt(bookings.startAt, range.toUtc),
        sp.location ? eq(bookings.locationId, sp.location) : undefined,
        sp.staff ? eq(bookings.staffId, sp.staff) : undefined,
        sp.status
          ? eq(bookings.status, sp.status as typeof bookings.status.enumValues[number])
          : undefined,
      ),
      orderBy: (b, { desc }) => [desc(b.startAt)],
      with: {
        client: { columns: { name: true, phone: true } },
        services: { with: { service: { columns: { name: true } } } },
      },
    }),
  ]);

  const staffMap = new Map(staffList.map((s) => [s.id, s.name]));
  const locationMap = new Map(locationList.map((l) => [l.id, l.name]));

  const total = rows.length;
  const completed = rows.filter((b) => b.status === "completed").length;
  const cancelled = rows.filter((b) => b.status === "cancelled").length;
  const noShow = rows.filter((b) => b.status === "no_show").length;
  const closed = completed + noShow;
  const attendance = closed > 0 ? Math.round((completed / closed) * 100) : null;

  const tableRows = rows.map((b) => ({
    fecha: fmtDateTime(b.startAt),
    cliente: b.client?.name ?? "—",
    telefono: b.client?.phone ?? "—",
    profesional: staffMap.get(b.staffId) ?? "—",
    sede: locationMap.get(b.locationId) ?? "—",
    servicios: b.services.map((s) => s.service?.name).filter(Boolean).join(", "),
    estado: BOOKING_STATUS_LABEL[b.status] ?? b.status,
  }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader
          title="Reporte de reservas"
          subtitle="Citas del periodo con su estado, profesional y sede."
        />

        <div className="mt-6 space-y-6">
          <SectionCard>
            <ReportFilters
              from={range.fromYmd}
              to={range.toYmd}
              locations={locationList.map((l) => ({ label: l.name, value: l.id }))}
              staff={staffList.map((s) => ({ label: s.name, value: s.id }))}
              statuses={Object.entries(BOOKING_STATUS_LABEL).map(([value, label]) => ({
                label,
                value,
              }))}
            />
          </SectionCard>

          <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2! xl:grid-cols-5!">
            <StatCard label="Total reservas" value={total} icon="pi-calendar" />
            <StatCard label="Completadas" value={completed} tone="success" />
            <StatCard label="Canceladas" value={cancelled} tone="danger" />
            <StatCard label="No asistió" value={noShow} tone="warning" />
            <StatCard
              label="Tasa de asistencia"
              value={attendance === null ? "—" : `${attendance}%`}
              sub="Completadas vs. no asistió"
            />
          </div>

          <SectionCard title="Detalle" dividedHeader bodyClassName="p-0">
            <div className="min-w-0 overflow-x-auto p-3">
              <ReportTable
                rows={tableRows}
                fileName="reporte-reservas"
                columns={[
                  { key: "fecha", header: "Fecha" },
                  { key: "cliente", header: "Cliente" },
                  { key: "telefono", header: "Teléfono" },
                  { key: "profesional", header: "Profesional" },
                  { key: "sede", header: "Sede" },
                  { key: "servicios", header: "Servicios" },
                  { key: "estado", header: "Estado" },
                ]}
              />
            </div>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
