import { listPaidPackageProducts } from "@/lib/paid-package-products";
import { db, orders, expenses, commissions, packagePayments } from "@vitalsync/db";
import { and, eq, gte, lt } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
import { Card } from "@/lib/primereact";
import { PageMain } from "@/components/prime/form-layout";
import { MonthPicker } from "@/components/reports/month-picker";
import { parseMonthRange } from "@/lib/reports";
import { getTenantMoney } from "@/lib/tenant-money";

export default async function AccountingDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const ctx = await requireFeature("accounting");
  if (!ctx) return null;
  const { money: formatCOP } = await getTenantMoney(ctx.tenantId);

  const sp = await searchParams;
  const range = parseMonthRange(sp.month);
  const { fromUtc: monthStart, toUtc: monthEnd } = range;

  const [closedOrders, monthPkgPayments, monthExpenses, monthCommissions] = await Promise.all([
    db.query.orders.findMany({
      where: and(
        eq(orders.tenantId, ctx.tenantId),
        eq(orders.status, "closed"),
        gte(orders.closedAt!, monthStart),
        lt(orders.closedAt!, monthEnd),
      ),
    }),
    db.query.packagePayments.findMany({
      where: and(
        eq(packagePayments.tenantId, ctx.tenantId),
        gte(packagePayments.paidAt, monthStart),
        lt(packagePayments.paidAt, monthEnd),
      ),
      columns: { amountCents: true },
    }),
    db.query.expenses.findMany({
      where: and(
        eq(expenses.tenantId, ctx.tenantId),
        gte(expenses.date, monthStart),
        lt(expenses.date, monthEnd),
      ),
    }),
    db.query.commissions.findMany({
      where: and(
        eq(commissions.tenantId, ctx.tenantId),
        eq(commissions.status, "paid"),
        gte(commissions.createdAt, monthStart),
        lt(commissions.createdAt, monthEnd),
      ),
    }),
  ]);

  const paidProducts = await listPaidPackageProducts(ctx.tenantId, monthStart, monthEnd);
  const revenue = closedOrders.reduce((s, o) => s + o.totalCents, 0)
    + monthPkgPayments.reduce((s, p) => s + p.amountCents, 0)
    + paidProducts.reduce((s, product) => s + product.totalCents, 0);
  const expTotal = monthExpenses.reduce((s, e) => s + e.totalCents, 0);
  const commTotal = monthCommissions.reduce((s, c) => s + c.amountCents, 0);
  // COGS requires joining order_items → products.costCents; for this MVP dashboard
  // we surface taxCents as a separate line instead of approximating COGS.
  const taxCollected = closedOrders.reduce((s, o) => s + o.taxCents, 0);
  const grossProfit = revenue - taxCollected;
  const netProfit = grossProfit - commTotal - expTotal;

  return (
    <PageMain>
      <section className="w-full">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="m-0 text-2xl font-extrabold text-900 md:text-3xl">
              P&amp;L
            </h1>

            <p className="m-0 mt-2 max-w-2xl text-sm leading-6 text-color-secondary md:text-base">
              Resumen financiero de {range.label}.
            </p>
          </div>

          <MonthPicker
            ym={range.ym}
            prevYm={range.prevYm}
            nextYm={range.nextYm}
            isCurrent={range.isCurrent}
          />
        </div>

        <div className="grid! grid-cols-1! gap-4 sm:grid-cols-2! xl:grid-cols-5!">
          {[
            ["Ingresos brutos", revenue],
            ["Gastos operativos", expTotal],
            ["Comisiones pagadas", commTotal],
            ["IVA causado", taxCollected],
            ["Utilidad neta", netProfit],
          ].map(([label, value]) => (
            <Card
              key={label}
              className="
                overflow-hidden rounded-[24px]
                border border-border/70 bg-card/90
                shadow-[0_10px_30px_rgba(0,0,0,0.04)]
                backdrop-blur-xl
              "
            >
              <p className="m-0 text-sm font-semibold text-color-secondary">
                {label}
              </p>
  
              <p className="m-0 mt-2 text-2xl font-extrabold text-900">
                {formatCOP(value as number)}
              </p>
            </Card>
          ))}
        </div>
      </section>
    </PageMain>
  );
}
