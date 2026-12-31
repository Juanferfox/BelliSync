import { db, expenses, expenseCategories, locations, suppliers } from "@vitalsync/db";
import { and, eq, gte, isNull, lt } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
import {
  PageMain,
  PageHeader,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";
import { ReportFilters } from "@/components/reports/report-filters";
import { ReportTable } from "@/components/reports/report-table";
import { StatCard } from "@/components/reports/stat-card";
import { parseReportRange, fmtDate } from "@/lib/reports";
import { getTenantMoney } from "@/lib/tenant-money";

const METHOD_LABEL: Record<string, string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  card: "Tarjeta",
  other: "Otro",
};

const METHOD_OPTIONS = Object.entries(METHOD_LABEL).map(([value, label]) => ({ label, value }));

export default async function ExpensesReportPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    location?: string;
    category?: string;
    method?: string;
  }>;
}) {
  const ctx = await requireFeature("accounting");
  if (!ctx) return null;
  const { money: COP } = await getTenantMoney(ctx.tenantId);
  const sp = await searchParams;
  const range = parseReportRange(sp);

  const [expenseRows, categoryList, supplierList, locationList] = await Promise.all([
    db.query.expenses.findMany({
      where: and(
        eq(expenses.tenantId, ctx.tenantId),
        gte(expenses.date, range.fromUtc),
        lt(expenses.date, range.toUtc),
        sp.location ? eq(expenses.locationId, sp.location) : undefined,
        sp.category ? eq(expenses.categoryId, sp.category) : undefined,
        sp.method ? eq(expenses.paymentMethod, sp.method) : undefined,
      ),
      orderBy: (e, { desc }) => [desc(e.date)],
    }),
    db.query.expenseCategories.findMany({
      where: eq(expenseCategories.tenantId, ctx.tenantId),
      columns: { id: true, name: true, deductible: true },
      orderBy: (c, { asc }) => [asc(c.name)],
    }),
    db.query.suppliers.findMany({
      where: and(eq(suppliers.tenantId, ctx.tenantId), isNull(suppliers.deletedAt)),
      columns: { id: true, name: true },
    }),
    db.query.locations.findMany({
      where: eq(locations.tenantId, ctx.tenantId),
      columns: { id: true, name: true },
      orderBy: (l, { asc }) => [asc(l.name)],
    }),
  ]);

  const categoryById = new Map(categoryList.map((c) => [c.id, c]));
  const supplierById = new Map(supplierList.map((s) => [s.id, s.name]));
  const locationById = new Map(locationList.map((l) => [l.id, l.name]));

  const total = expenseRows.reduce((s, e) => s + e.totalCents, 0);
  const taxTotal = expenseRows.reduce((s, e) => s + e.taxCents, 0);
  const count = expenseRows.length;
  const avg = count > 0 ? Math.round(total / count) : 0;
  const deductibleTotal = expenseRows.reduce(
    (s, e) => (categoryById.get(e.categoryId)?.deductible ? s + e.totalCents : s),
    0,
  );

  // Resumen por categoría, de mayor a menor gasto.
  const byCategory = new Map<string, { total: number; count: number }>();
  for (const e of expenseRows) {
    const acc = byCategory.get(e.categoryId) ?? { total: 0, count: 0 };
    acc.total += e.totalCents;
    acc.count += 1;
    byCategory.set(e.categoryId, acc);
  }
  const categoryRows = [...byCategory.entries()]
    .sort((a, b) => b[1].total - a[1].total)
    .map(([id, acc]) => ({
      categoria: categoryById.get(id)?.name ?? "—",
      deducible: categoryById.get(id)?.deductible ? "Sí" : "No",
      gastos: acc.count,
      total: COP(acc.total),
      participacion: total > 0 ? `${Math.round((acc.total / total) * 100)}%` : "0%",
    }));

  // Resumen por método de pago.
  const byMethod = new Map<string, number>();
  for (const e of expenseRows) {
    byMethod.set(e.paymentMethod, (byMethod.get(e.paymentMethod) ?? 0) + e.totalCents);
  }
  const methodRows = [...byMethod.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([method, amount]) => ({
      metodo: METHOD_LABEL[method] ?? method,
      total: COP(amount),
      participacion: total > 0 ? `${Math.round((amount / total) * 100)}%` : "0%",
    }));

  const detailRows = expenseRows.map((e) => ({
    fecha: fmtDate(e.date),
    categoria: categoryById.get(e.categoryId)?.name ?? "—",
    proveedor: e.supplierId ? supplierById.get(e.supplierId) ?? "—" : "—",
    descripcion: e.description ?? "—",
    metodo: METHOD_LABEL[e.paymentMethod] ?? e.paymentMethod,
    sede: e.locationId ? locationById.get(e.locationId) ?? "—" : "—",
    iva: COP(e.taxCents),
    total: COP(e.totalCents),
  }));

  const topCategory = categoryRows[0];

  return (
    <PageMain>
      <PageContainer>
        <PageHeader
          title="Reporte de gastos"
          subtitle="En qué se va la plata: total del periodo, desglose por categoría y método de pago, y el detalle de cada gasto."
        />

        <div className="mt-6 space-y-6">
          <SectionCard>
            <ReportFilters
              from={range.fromYmd}
              to={range.toYmd}
              locations={locationList.map((l) => ({ label: l.name, value: l.id }))}
              categories={categoryList.map((c) => ({ label: c.name, value: c.id }))}
              methods={METHOD_OPTIONS}
            />
          </SectionCard>

          <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2! xl:grid-cols-5!">
            <StatCard label="Total gastado" value={COP(total)} tone="danger" icon="pi-arrow-up-right" />
            <StatCard label="N.º de gastos" value={count} icon="pi-list" />
            <StatCard label="Gasto promedio" value={COP(avg)} icon="pi-chart-bar" />
            <StatCard
              label="IVA de gastos"
              value={COP(taxTotal)}
              icon="pi-percentage"
              sub="Descontable"
            />
            <StatCard
              label="Mayor categoría"
              value={topCategory?.categoria ?? "—"}
              icon="pi-tag"
              sub={topCategory ? `${topCategory.total} · ${topCategory.participacion}` : undefined}
            />
          </div>

          <SectionCard title="Gasto por categoría" dividedHeader bodyClassName="p-0">
            <div className="min-w-0 overflow-x-auto p-3">
              <ReportTable
                rows={categoryRows}
                columns={[
                  { key: "categoria", header: "Categoría" },
                  { key: "deducible", header: "Deducible" },
                  { key: "gastos", header: "N.º gastos" },
                  { key: "total", header: "Total" },
                  { key: "participacion", header: "% del total" },
                ]}
                fileName="gastos-por-categoria"
                emptyMessage="Sin gastos en el periodo seleccionado"
              />
            </div>
          </SectionCard>

          <SectionCard title="Gasto por método de pago" dividedHeader bodyClassName="p-0">
            <div className="min-w-0 overflow-x-auto p-3">
              <ReportTable
                rows={methodRows}
                columns={[
                  { key: "metodo", header: "Método" },
                  { key: "total", header: "Total" },
                  { key: "participacion", header: "% del total" },
                ]}
                fileName="gastos-por-metodo"
                emptyMessage="Sin gastos en el periodo seleccionado"
              />
            </div>
          </SectionCard>

          <SectionCard
            title="Detalle de gastos"
            description={`Deducibles en el periodo: ${COP(deductibleTotal)}`}
            dividedHeader
            bodyClassName="p-0"
          >
            <div className="min-w-0 overflow-x-auto p-3">
              <ReportTable
                rows={detailRows}
                columns={[
                  { key: "fecha", header: "Fecha" },
                  { key: "categoria", header: "Categoría" },
                  { key: "proveedor", header: "Proveedor" },
                  { key: "descripcion", header: "Descripción" },
                  { key: "metodo", header: "Método" },
                  { key: "sede", header: "Sede" },
                  { key: "iva", header: "IVA" },
                  { key: "total", header: "Total" },
                ]}
                fileName="gastos-detalle"
                emptyMessage="Sin gastos en el periodo seleccionado"
              />
            </div>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
