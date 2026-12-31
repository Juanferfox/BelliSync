import { listPaidPackageProducts } from "@/lib/paid-package-products";
import { db, orders, payments, expenses, locations, packagePayments } from "@vitalsync/db";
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
import { parseReportRange } from "@/lib/reports";
import { getTenantMoney } from "@/lib/tenant-money";

/** Métodos que se reportan como "caja". `other` solo aplica a egresos. */
const METHOD_LABEL: Record<string, string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  card: "Tarjeta",
  other: "Otro",
  unrecorded: "Sin método registrado",
};

const METHOD_ORDER = ["cash", "transfer", "card", "other", "unrecorded"] as const;

export default async function CashReportPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    location?: string;
  }>;
}) {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const { money: COP } = await getTenantMoney(ctx.tenantId);
  const sp = await searchParams;
  const range = parseReportRange(sp);

  const [locationList, paymentRows, expenseRows, abonoRows] = await Promise.all([
    db.query.locations.findMany({
      where: eq(locations.tenantId, ctx.tenantId),
      columns: { id: true, name: true },
      orderBy: (l, { asc }) => [asc(l.name)],
    }),
    // Ingresos: pagos completados de órdenes cerradas en el rango (por método).
    db
      .select({ gateway: payments.gateway, amount: payments.amountCents })
      .from(payments)
      .innerJoin(orders, eq(orders.id, payments.orderId))
      .where(
        and(
          eq(orders.tenantId, ctx.tenantId),
          eq(orders.status, "closed"),
          eq(payments.status, "completed"),
          gte(orders.closedAt, range.fromUtc),
          lt(orders.closedAt, range.toUtc),
          sp.location ? eq(orders.locationId, sp.location) : undefined,
        ),
      ),
    // Egresos: gastos del rango (por método de pago).
    db
      .select({ method: expenses.paymentMethod, total: expenses.totalCents })
      .from(expenses)
      .where(
        and(
          eq(expenses.tenantId, ctx.tenantId),
          gte(expenses.date, range.fromUtc),
          lt(expenses.date, range.toUtc),
          sp.location ? eq(expenses.locationId, sp.location) : undefined,
        ),
      ),
    // Ingresos: abonos de paquetes (tratamientos multi-sesión) del rango.
    db
      .select({ method: packagePayments.method, amount: packagePayments.amountCents })
      .from(packagePayments)
      .where(
        and(
          eq(packagePayments.tenantId, ctx.tenantId),
          gte(packagePayments.paidAt, range.fromUtc),
          lt(packagePayments.paidAt, range.toUtc),
        ),
      ),
  ]);

  // Acumula ingresos y egresos por método.
  const income: Record<string, number> = {};
  for (const p of paymentRows) income[p.gateway] = (income[p.gateway] ?? 0) + p.amount;
  // Los abonos no están atados a una sede; se incluyen solo en la vista global.
  if (!sp.location) {
    for (const a of abonoRows) income[a.method] = (income[a.method] ?? 0) + a.amount;
  }

  if (!sp.location) {
    const paidProducts = await listPaidPackageProducts(ctx.tenantId, range.fromUtc, range.toUtc);
    for (const product of paidProducts) income[product.method] = (income[product.method] ?? 0) + product.totalCents;
  }

  const outflow: Record<string, number> = {};
  for (const e of expenseRows) outflow[e.method] = (outflow[e.method] ?? 0) + e.total;

  const totalIncome = Object.values(income).reduce((s, n) => s + n, 0);
  const totalOutflow = Object.values(outflow).reduce((s, n) => s + n, 0);
  const net = totalIncome - totalOutflow;

  const cashNet = (income.cash ?? 0) - (outflow.cash ?? 0);
  const transferNet = (income.transfer ?? 0) - (outflow.transfer ?? 0);

  // Filas de la tabla: un renglón por método con ingresos / egresos / neto.
  const methods = METHOD_ORDER.filter(
    (m) => income[m] !== undefined || outflow[m] !== undefined,
  );
  const tableRows = methods.map((m) => ({
    metodo: METHOD_LABEL[m] ?? m,
    ingresos: COP(income[m] ?? 0),
    egresos: COP(outflow[m] ?? 0),
    neto: COP((income[m] ?? 0) - (outflow[m] ?? 0)),
  }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader
          title="Reporte de caja"
          subtitle="Cuánto hay en caja por método (efectivo y transferencia), considerando ingresos (ventas) y egresos (gastos) del periodo."
        />

        <div className="mt-6 space-y-6">
          <SectionCard>
            <ReportFilters
              from={range.fromYmd}
              to={range.toYmd}
              locations={locationList.map((l) => ({ label: l.name, value: l.id }))}
            />
          </SectionCard>

          <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2! xl:grid-cols-5!">
            <StatCard
              label="Efectivo en caja"
              value={COP(cashNet)}
              tone={cashNet < 0 ? "danger" : "success"}
              icon="pi-money-bill"
              sub="Ingresos − egresos en efectivo"
            />
            <StatCard
              label="Transferencias"
              value={COP(transferNet)}
              tone={transferNet < 0 ? "danger" : "success"}
              icon="pi-credit-card"
              sub="Ingresos − egresos por transferencia"
            />
            <StatCard label="Total ingresos" value={COP(totalIncome)} tone="success" icon="pi-arrow-down-left" />
            <StatCard label="Total egresos" value={COP(totalOutflow)} tone="danger" icon="pi-arrow-up-right" />
            <StatCard
              label="Neto del periodo"
              value={COP(net)}
              tone={net < 0 ? "danger" : "default"}
              sub="Todos los métodos"
            />
          </div>

          <SectionCard title="Detalle por método" dividedHeader bodyClassName="p-0">
            <div className="min-w-0 overflow-x-auto p-3">
              <ReportTable
                rows={tableRows}
                columns={[
                  { key: "metodo", header: "Método" },
                  { key: "ingresos", header: "Ingresos" },
                  { key: "egresos", header: "Egresos" },
                  { key: "neto", header: "Neto" },
                ]}
                fileName="caja"
                emptyMessage="Sin movimientos en el periodo seleccionado"
              />
            </div>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
