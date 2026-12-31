import { listPaidPackageProducts } from "@/lib/paid-package-products";
import Link from "next/link";
import { db, bookings, orders, clients, supplies, packagePayments } from "@vitalsync/db";
import { and, eq, gte, lt, lte, ne, sql } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { PageMain, PageHeader, PageContainer } from "@/components/prime/form-layout";
import { StatCard } from "@/components/reports/stat-card";
import { parseReportRange } from "@/lib/reports";
import { getTenantMoney } from "@/lib/tenant-money";
import { getTenantSubscription } from "@/lib/subscription";
import { hasFeature, type Feature } from "@/lib/entitlements";

const REPORTS: {
  href: string;
  icon: string;
  title: string;
  description: string;
  feature?: Feature;
}[] = [
  {
    href: "/reports/bookings",
    icon: "pi-calendar",
    title: "Reservas",
    description:
      "Citas por periodo, profesional, sede y estado. Tasa de asistencia, cancelaciones y no-shows.",
  },
  {
    href: "/reports/sales",
    icon: "pi-shopping-cart",
    title: "Ventas",
    description:
      "Facturación del periodo, ticket promedio y los servicios y productos que más venden.",
  },
  {
    href: "/reports/cash",
    icon: "pi-wallet",
    title: "Caja",
    description:
      "Cuánto hay en caja por efectivo y transferencia, con ingresos (ventas) y egresos (gastos) del periodo.",
  },
  {
    href: "/reports/expenses",
    icon: "pi-arrow-up-right",
    title: "Gastos",
    description:
      "En qué se va la plata: total del periodo, desglose por categoría y método de pago, y el detalle de cada gasto.",
    feature: "accounting",
  },
  {
    href: "/reports/clients",
    icon: "pi-users",
    title: "Clientes",
    description:
      "Clientes nuevos por periodo, visitas y top de clientes por gasto.",
  },
  {
    href: "/reports/supplies",
    icon: "pi-box",
    title: "Insumos",
    description:
      "Consumo del periodo, costo estimado y los insumos con stock bajo el mínimo.",
  },
];

export default async function ReportsHubPage() {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const { money: COP } = await getTenantMoney(ctx.tenantId);

  // Oculta los reportes de módulos que el plan no incluye (el gate real está
  // en la propia página vía requireFeature).
  const sub = await getTenantSubscription(ctx.tenantId);
  const visibleReports = REPORTS.filter((r) => !r.feature || hasFeature(sub?.plan, r.feature));

  // KPIs del mes corrido.
  const { fromUtc, toUtc } = parseReportRange({});

  const paidProducts = await listPaidPackageProducts(ctx.tenantId, fromUtc, toUtc);
  const productsRevenue = paidProducts.reduce((sum, product) => sum + product.totalCents, 0);
  const [bookingCount, salesRow, pkgPaymentsRow, newClients, lowStock] = await Promise.all([
    db.$count(
      bookings,
      and(
        eq(bookings.tenantId, ctx.tenantId),
        gte(bookings.startAt, fromUtc),
        lt(bookings.startAt, toUtc),
        ne(bookings.status, "cancelled"),
      ),
    ),
    db
      .select({ total: sql<number>`coalesce(sum(${orders.totalCents}), 0)` })
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, ctx.tenantId),
          eq(orders.status, "closed"),
          gte(orders.closedAt, fromUtc),
          lt(orders.closedAt, toUtc),
        ),
      ),
    db
      .select({ total: sql<number>`coalesce(sum(${packagePayments.amountCents}), 0)` })
      .from(packagePayments)
      .where(
        and(
          eq(packagePayments.tenantId, ctx.tenantId),
          gte(packagePayments.paidAt, fromUtc),
          lt(packagePayments.paidAt, toUtc),
        ),
      ),
    db.$count(
      clients,
      and(
        eq(clients.tenantId, ctx.tenantId),
        gte(clients.createdAt, fromUtc),
        lt(clients.createdAt, toUtc),
      ),
    ),
    db.$count(
      supplies,
      and(
        eq(supplies.tenantId, ctx.tenantId),
        eq(supplies.isActive, true),
        lte(supplies.stockQty, supplies.minStock),
        sql`${supplies.minStock} > 0`,
      ),
    ),
  ]);

  return (
    <PageMain>
      <PageContainer>
        <PageHeader
          title="Reportes"
          subtitle="Toda la información de tu negocio en un solo lugar. KPIs del mes corrido."
        />

        <div className="mt-6 grid! grid-cols-1! gap-3 sm:grid-cols-2! xl:grid-cols-4!">
          <StatCard label="Reservas del mes" value={bookingCount} icon="pi-calendar" />
          <StatCard
            label="Ventas del mes"
            value={COP(Number(salesRow[0]?.total ?? 0) + Number(pkgPaymentsRow[0]?.total ?? 0) + productsRevenue)}
            icon="pi-dollar"
          />
          <StatCard label="Clientes nuevos" value={newClients} icon="pi-user-plus" />
          <StatCard
            label="Insumos en stock bajo"
            value={lowStock}
            icon="pi-exclamation-triangle"
            tone={lowStock > 0 ? "danger" : "success"}
          />
        </div>

        <div className="mt-6 grid! grid-cols-1! gap-4 sm:grid-cols-2!">
          {visibleReports.map((r) => (
            <Link
              key={r.href}
              href={r.href}
              className="
                group rounded-2xl border border-border/70 bg-card/90 p-5
                no-underline shadow-[var(--app-shadow)] transition-all
                hover:-translate-y-0.5 hover:border-primary/40
              "
            >
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10">
                  <i className={`pi ${r.icon} text-primary`} />
                </span>
                <h2 className="m-0 text-lg font-extrabold text-900 group-hover:text-primary">
                  {r.title}
                </h2>
                <i className="pi pi-arrow-right ml-auto text-sm text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
              </div>
              <p className="m-0 mt-3 text-sm leading-6 text-color-secondary">
                {r.description}
              </p>
            </Link>
          ))}
        </div>
      </PageContainer>
    </PageMain>
  );
}
