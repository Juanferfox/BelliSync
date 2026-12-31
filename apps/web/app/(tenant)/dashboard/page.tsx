import { Card, Button } from "@/lib/primereact";
import { PageHeader, PageMain, PageContainer, FormGrid } from "@/components/prime/form-layout";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { BookingLinkCard } from "@/components/booking-link-card";
import { db, tenantDomains, orders, orderItems, services } from "@vitalsync/db";
import { and, eq, isNotNull, gte } from "drizzle-orm";
import Link from "next/link";
import {
  DashboardRevenueChart,
  type PeriodKey,
  type PeriodData,
} from "./revenue-chart";
import {
  CalendarDays,
  Users,
  WalletCards,
  ChartNoAxesCombined,
} from "lucide-react";

const dashboardCards = [
  { titleKey: "nav.calendar", descKey: "dashboard.card-calendar-desc", btnKey: "dashboard.card-calendar-btn", href: "/calendar", icon: CalendarDays },
  { titleKey: "nav.clients", descKey: "dashboard.card-clients-desc", btnKey: "dashboard.card-clients-btn", href: "/clients", icon: Users },
  { titleKey: "nav.pos", descKey: "dashboard.card-pos-desc", btnKey: "dashboard.card-pos-btn", href: "/pos", icon: WalletCards },
  { titleKey: "nav.accounting", descKey: "dashboard.card-accounting-desc", btnKey: "dashboard.card-accounting-btn", href: "/accounting/dashboard", icon: ChartNoAxesCombined },
] as const;

export default async function DashboardPage() {
  const ctx = await requireTenantAccess();
  const locale = await getLocale();
  const t = getT(locale);

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "https://vitalsyncapp.cloud").replace(
    /\/$/,
    "",
  );
  // Si el negocio tiene un dominio propio verificado, el link de reservas lo usa.
  const customDomain = await db.query.tenantDomains.findFirst({
    where: and(
      eq(tenantDomains.tenantId, ctx.tenantId),
      isNotNull(tenantDomains.verifiedAt),
    ),
    columns: { host: true },
  });
  const base = customDomain ? `https://${customDomain.host}` : appUrl;
  const bookingUrl = `${base}/book/${ctx.tenantSlug}`;

  // ── Ingresos por servicio (solo servicios, órdenes cerradas) ──────────────
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayMs = 24 * 60 * 60 * 1000;
  const windows: Record<PeriodKey, Date> = {
    today: startOfToday,
    d7: new Date(now.getTime() - 7 * dayMs),
    d15: new Date(now.getTime() - 15 * dayMs),
    month: new Date(now.getTime() - 30 * dayMs),
    year: new Date(now.getTime() - 365 * dayMs),
  };

  const rows = await db
    .select({
      serviceName: services.name,
      qty: orderItems.qty,
      totalCents: orderItems.totalCents,
      closedAt: orders.closedAt,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .innerJoin(services, eq(orderItems.itemId, services.id))
    .where(
      and(
        eq(orders.tenantId, ctx.tenantId),
        eq(orders.status, "closed"),
        eq(orderItems.itemType, "service"),
        gte(orders.closedAt!, windows.year),
      ),
    );

  const periodKeys: PeriodKey[] = ["today", "d7", "d15", "month", "year"];
  const buckets: Record<PeriodKey, Map<string, { revenue: number; qty: number }>> = {
    today: new Map(),
    d7: new Map(),
    d15: new Map(),
    month: new Map(),
    year: new Map(),
  };

  for (const r of rows) {
    if (!r.closedAt) continue;
    const when = new Date(r.closedAt);
    for (const key of periodKeys) {
      if (when >= windows[key]) {
        const m = buckets[key];
        const prev = m.get(r.serviceName) ?? { revenue: 0, qty: 0 };
        prev.revenue += r.totalCents;
        prev.qty += r.qty;
        m.set(r.serviceName, prev);
      }
    }
  }

  const revenueData = periodKeys.reduce(
    (acc, key) => {
      const ranked = [...buckets[key].entries()]
        .map(([name, v]) => ({ name, revenue: v.revenue, qty: v.qty }))
        .sort((a, b) => b.revenue - a.revenue);
      acc[key] = {
        revenue: ranked.reduce((s, x) => s + x.revenue, 0),
        services: ranked,
      };
      return acc;
    },
    {} as Record<PeriodKey, PeriodData>,
  );

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={t("dashboard.title")} subtitle={t("dashboard.subtitle")} />

        <div className="mt-6">
          <BookingLinkCard
            url={bookingUrl}
            labels={{
              title: t("dashboard.booking-link-title"),
              desc: t("dashboard.booking-link-desc"),
              copy: t("dashboard.booking-link-copy"),
              copied: t("dashboard.booking-link-copied"),
              open: t("dashboard.booking-link-open"),
              share: t("dashboard.booking-link-share"),
            }}
          />
        </div>

        <div className="mt-6">
          <DashboardRevenueChart
            data={revenueData}
            labels={{
              title: t("dashboard.revenue-chart-title"),
              subtitle: t("dashboard.revenue-chart-subtitle"),
              totalRevenue: t("dashboard.revenue-total"),
              topService: t("dashboard.revenue-top-service"),
              unitsSold: t("dashboard.revenue-units"),
              revenueAxis: t("dashboard.revenue-axis"),
              noData: t("dashboard.revenue-no-data"),
              periods: {
                today: t("dashboard.period-today"),
                d7: t("dashboard.period-7d"),
                d15: t("dashboard.period-15d"),
                month: t("dashboard.period-month"),
                year: t("dashboard.period-year"),
              },
            }}
          />
        </div>

        <div className="mt-6">
          <FormGrid variant="cards">
        {dashboardCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card
              key={item.href}
              className="border-round-2xl h-full shadow-1 transition-all transition-duration-300 hover:-translate-y-1 hover:shadow-3"
            >
              <div className="flex h-full flex-column">
                <div
                  className="border-round-xl mb-4 flex h-3rem w-3rem align-items-center justify-content-center text-white"
                  style={{
                    background:
                      "linear-gradient(135deg,hsl(var(--primary)),hsl(var(--secondary)))",
                  }}
                >
                  <Icon className="size-6" />
                </div>

                <h2 className="text-900 m-0 text-xl font-extrabold">{t(item.titleKey)}</h2>

                <p className="text-color-secondary m-0 mt-2 flex-1 text-sm line-height-3">
                  {t(item.descKey)}
                </p>

                <Link href={item.href} className="mt-5 no-underline">
                  <Button label={t(item.btnKey)} size="small" className="border-round-lg w-full font-bold" />
                </Link>
              </div>
            </Card>
          );
        })}
          </FormGrid>
        </div>
      </PageContainer>
    </PageMain>
  );
}
