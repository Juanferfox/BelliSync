import { db, clients, orders, bookings } from "@vitalsync/db";
import { and, eq, gte, lt, sql } from "drizzle-orm";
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
import { fmtDate, parseReportRange } from "@/lib/reports";
import { getTenantMoney } from "@/lib/tenant-money";

export default async function ClientsReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const { money: COP } = await getTenantMoney(ctx.tenantId);
  const sp = await searchParams;
  const range = parseReportRange(sp);

  const [totalClients, newClientList, spendRows, visitRows] = await Promise.all([
    db.$count(clients, eq(clients.tenantId, ctx.tenantId)),
    db.query.clients.findMany({
      where: and(
        eq(clients.tenantId, ctx.tenantId),
        gte(clients.createdAt, range.fromUtc),
        lt(clients.createdAt, range.toUtc),
      ),
      columns: { id: true, name: true, phone: true, email: true, createdAt: true },
      orderBy: (c, { desc }) => [desc(c.createdAt)],
    }),
    // Gasto por cliente en el periodo (órdenes cerradas).
    db
      .select({
        clientId: orders.clientId,
        name: clients.name,
        phone: clients.phone,
        total: sql<number>`sum(${orders.totalCents})`,
        ordersCount: sql<number>`count(*)`,
      })
      .from(orders)
      .innerJoin(clients, eq(orders.clientId, clients.id))
      .where(
        and(
          eq(orders.tenantId, ctx.tenantId),
          eq(orders.status, "closed"),
          gte(orders.closedAt, range.fromUtc),
          lt(orders.closedAt, range.toUtc),
        ),
      )
      .groupBy(orders.clientId, clients.name, clients.phone)
      .orderBy(sql`sum(${orders.totalCents}) desc`)
      .limit(20),
    // Visitas (citas completadas) por cliente en el periodo.
    db
      .select({
        clientId: bookings.clientId,
        visits: sql<number>`count(*)`,
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.tenantId, ctx.tenantId),
          eq(bookings.status, "completed"),
          gte(bookings.startAt, range.fromUtc),
          lt(bookings.startAt, range.toUtc),
        ),
      )
      .groupBy(bookings.clientId),
  ]);

  const visitsMap = new Map(
    visitRows.filter((v) => v.clientId).map((v) => [v.clientId as string, Number(v.visits)]),
  );

  const topRows = spendRows.map((r) => ({
    cliente: r.name ?? "—",
    telefono: r.phone ?? "—",
    ordenes: Number(r.ordersCount),
    visitas: r.clientId ? (visitsMap.get(r.clientId) ?? 0) : 0,
    gastado: COP(Number(r.total)),
  }));

  const newRows = newClientList.map((c) => ({
    cliente: c.name,
    telefono: c.phone ?? "—",
    email: c.email ?? "—",
    registrado: fmtDate(c.createdAt),
    visitas: visitsMap.get(c.id) ?? 0,
  }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader
          title="Reporte de clientes"
          subtitle="Crecimiento de tu base de clientes y quiénes más te compran."
        />

        <div className="mt-6 space-y-6">
          <SectionCard>
            <ReportFilters from={range.fromYmd} to={range.toYmd} />
          </SectionCard>

          <div className="grid! grid-cols-1! gap-3 sm:grid-cols-3!">
            <StatCard label="Base total de clientes" value={totalClients} icon="pi-users" />
            <StatCard
              label="Nuevos en el periodo"
              value={newClientList.length}
              icon="pi-user-plus"
              tone="success"
            />
            <StatCard
              label="Clientes con compras"
              value={spendRows.length}
              icon="pi-shopping-bag"
            />
          </div>

          <SectionCard
            title="Top clientes por gasto"
            description="Órdenes cerradas del periodo"
            dividedHeader
            bodyClassName="p-0"
          >
            <div className="min-w-0 overflow-x-auto p-3">
              <ReportTable
                rows={topRows}
                fileName="reporte-top-clientes"
                columns={[
                  { key: "cliente", header: "Cliente" },
                  { key: "telefono", header: "Teléfono" },
                  { key: "ordenes", header: "Órdenes" },
                  { key: "visitas", header: "Visitas" },
                  { key: "gastado", header: "Gastado" },
                ]}
              />
            </div>
          </SectionCard>

          <SectionCard title="Clientes nuevos del periodo" dividedHeader bodyClassName="p-0">
            <div className="min-w-0 overflow-x-auto p-3">
              <ReportTable
                rows={newRows}
                fileName="reporte-clientes-nuevos"
                columns={[
                  { key: "cliente", header: "Cliente" },
                  { key: "telefono", header: "Teléfono" },
                  { key: "email", header: "Email" },
                  { key: "registrado", header: "Registrado" },
                  { key: "visitas", header: "Visitas en el periodo" },
                ]}
              />
            </div>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
