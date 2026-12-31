import { listPaidPackageProducts } from "@/lib/paid-package-products";
import { parseReportRange } from "@/lib/reports";
import { utcToLocalParts } from "@/lib/date-utils";
import { DEFAULT_BUSINESS_TZ } from "@/lib/booking/timezone";
import { db, orders, payments, locations, services, products, clients, orderItems, packagePayments, clientPackages } from "@vitalsync/db";
import { and, eq, gte, lt, inArray } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
import { requireMembership } from "@/lib/require-membership";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Card } from "@/lib/primereact";
import { Button } from "@/lib/primereact";
import { getTenantMoney } from "@/lib/tenant-money";
import { CierreTable } from "./cierre-table";
import { PrimeCalendarField } from "@/components/prime/calendar-fields";
import { PrimeDropdownField } from "@/components/prime/dropdown-fields";
import {
  FilterGrid,
  FormField,
  PageMain,
} from "@/components/prime/form-layout";

export default async function CierrePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; locationId?: string }>;
}) {
  const ctx = await requireFeature("cash_close");
  if (!ctx) return null;
  const { money: formatCOP } = await getTenantMoney(ctx.tenantId);
  const member = await requireMembership();
  const canManage = !!member && ["owner", "admin"].includes(member.role);
  const t = getT(await getLocale());

  const METHOD_LABEL: Record<string, string> = {
    cash: "Efectivo",
    transfer: "Transferencia",
    card: "Tarjeta",
    other: "Otro",
    unrecorded: "Sin método registrado",
  };

  const sp = await searchParams;
  const today = utcToLocalParts(new Date(), DEFAULT_BUSINESS_TZ).ymd;
  const date = sp.date ?? today;

  const locationList = await db.query.locations.findMany({
    where: eq(locations.tenantId, ctx.tenantId),
    orderBy: (t, { asc }) => [asc(t.name)],
  });

  const locationId = sp.locationId ?? locationList[0]?.id;

  const { fromUtc: dayStart, toUtc: dayEnd } = parseReportRange({ from: date, to: date });

  const closedOrders = locationId
    ? await db.query.orders.findMany({
        where: and(
          eq(orders.tenantId, ctx.tenantId),
          eq(orders.status, "closed"),
          eq(orders.locationId, locationId),
          gte(orders.closedAt, dayStart),
          lt(orders.closedAt, dayEnd),
        ),
        orderBy: (t, { desc }) => [desc(t.closedAt!)],
      })
    : [];

  const orderIds = closedOrders.map((o) => o.id);
  const paymentList =
    orderIds.length > 0
      ? await db.select().from(payments).where(inArray(payments.orderId, orderIds))
      : [];

  // Detail items for row expansion
  const orderItemList =
    orderIds.length > 0
      ? await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds))
      : [];

  const svcItemIds = [...new Set(orderItemList.filter((i) => i.itemType === "service").map((i) => i.itemId).filter((x): x is string => !!x))];
  const prdItemIds = [...new Set(orderItemList.filter((i) => i.itemType === "product").map((i) => i.itemId).filter((x): x is string => !!x))];
  const [svcRows, prdRows] = await Promise.all([
    svcItemIds.length > 0 ? db.query.services.findMany({ where: inArray(services.id, svcItemIds), columns: { id: true, name: true } }) : [],
    prdItemIds.length > 0 ? db.query.products.findMany({ where: inArray(products.id, prdItemIds), columns: { id: true, name: true } }) : [],
  ]);
  const nameById: Record<string, string> = {};
  for (const s of svcRows) nameById[s.id] = s.name;
  for (const p of prdRows) nameById[p.id] = p.name;

  const clientIds = [...new Set(closedOrders.map((o) => o.clientId).filter(Boolean) as string[])];
  const clientNameById: Record<string, string> = {};
  if (clientIds.length > 0) {
    const cRows = await db.query.clients.findMany({ where: inArray(clients.id, clientIds), columns: { id: true, name: true } });
    for (const c of cRows) clientNameById[c.id] = c.name;
  }

  const detailsByOrder: Record<string, { name: string; totalCents: number }[]> = {};
  for (const item of orderItemList) {
    if (!detailsByOrder[item.orderId]) detailsByOrder[item.orderId] = [];
    const name =
      item.itemType === "custom"
        ? (item.description ?? "Venta personalizada")
        : (nameById[item.itemId ?? ""] ?? item.description ?? item.itemType);
    detailsByOrder[item.orderId]!.push({ name, totalCents: item.totalCents });
  }

  // Abonos de paquetes del día (sin filtro de sede — no tienen locationId)
  const pkgPayments = await db.query.packagePayments.findMany({
    where: and(
      eq(packagePayments.tenantId, ctx.tenantId),
      gte(packagePayments.paidAt, dayStart),
      lt(packagePayments.paidAt, dayEnd),
    ),
    with: {
      clientPackage: {
        with: {
          client: { columns: { name: true } },
          package: { columns: { name: true } },
        },
      },
    },
  });

  const paidProductList = await listPaidPackageProducts(ctx.tenantId, dayStart, dayEnd);
  const totalsByGateway: Record<string, number> = {};
  for (const p of paymentList) {
    if (p.status === "completed") {
      totalsByGateway[p.gateway] = (totalsByGateway[p.gateway] ?? 0) + p.amountCents;
    }
  }
  for (const p of pkgPayments) {
    totalsByGateway[p.method] = (totalsByGateway[p.method] ?? 0) + p.amountCents;
  }

  for (const product of paidProductList) {
    totalsByGateway[product.method] = (totalsByGateway[product.method] ?? 0) + product.totalCents;
  }

  const totalRevenue =
    closedOrders.reduce((sum, o) => sum + o.totalCents, 0) +
    pkgPayments.reduce((sum, p) => sum + p.amountCents, 0) +
    paidProductList.reduce((sum, p) => sum + p.totalCents, 0);

  // Método de pago por orden (primer pago completado de cada orden).
  const methodByOrder: Record<string, string> = {};
  for (const p of paymentList) {
    if (p.status === "completed" && methodByOrder[p.orderId] === undefined) {
      methodByOrder[p.orderId] = p.gateway;
    }
  }

  const saleRows = closedOrders.map((o) => {
    const method = methodByOrder[o.id] ?? "cash";
    return {
      id: o.id,
      rowType: "sale" as const,
      sortAt: o.closedAt?.getTime() ?? 0,
      orderLabel: o.id.slice(0, 8),
      totalLabel: formatCOP(o.totalCents),
      closedAtLabel: o.closedAt?.toLocaleString("es-CO") ?? "-",
      methodLabel: METHOD_LABEL[method] ?? method,
      date: o.closedAt ? o.closedAt.toISOString().slice(0, 10) : date,
      method,
      clientName: o.clientId ? (clientNameById[o.clientId] ?? null) : null,
      items: (detailsByOrder[o.id] ?? []).map((i) => ({ name: i.name, totalLabel: formatCOP(i.totalCents) })),
    };
  });

  const abonoRows = pkgPayments.map((p) => {
    const pkgName = p.clientPackage?.package?.name ?? "Paquete";
    const items = [{ name: `Abono — ${pkgName}`, totalLabel: formatCOP(p.amountCents) }];
    return {
      id: p.id,
      rowType: "abono_paquete" as const,
      sortAt: p.paidAt.getTime(),
      orderLabel: `ABONO-${p.id.slice(0, 6).toUpperCase()}`,
      totalLabel: formatCOP(p.amountCents),
      closedAtLabel: p.paidAt.toLocaleString("es-CO"),
      methodLabel: METHOD_LABEL[p.method] ?? p.method,
      date: p.paidAt.toISOString().slice(0, 10),
      method: p.method,
      clientName: p.clientPackage?.client?.name ?? null,
      items,
    };
  });

  const productRows = paidProductList.map((product) => ({
    id: product.id, rowType: "producto_paquete" as const,
    sortAt: product.paidAt.getTime(),
    orderLabel: `PRODUCTO-${product.id.slice(0, 6).toUpperCase()}`,
    totalLabel: formatCOP(product.totalCents),
    closedAtLabel: product.paidAt.toLocaleString("es-CO", { timeZone: DEFAULT_BUSINESS_TZ }),
    methodLabel: METHOD_LABEL[product.method]!, method: product.method,
    date: utcToLocalParts(product.paidAt, DEFAULT_BUSINESS_TZ).ymd,
    clientName: product.clientName,
    items: [{ name: `${product.qty > 1 ? `${product.qty}× ` : ""}${product.name} (pagado) — ${product.packageName}`, totalLabel: formatCOP(product.totalCents) }],
  }));
  const rows = [...saleRows, ...abonoRows, ...productRows].sort(
    (a, b) => b.sortAt - a.sortAt,
  );

  // Catálogos para "Registrar venta pasada" (solo si puede gestionar).
  const [serviceList, productList, clientList] = canManage
    ? await Promise.all([
        db.query.services.findMany({
          where: and(eq(services.tenantId, ctx.tenantId), eq(services.isActive, true)),
          columns: { id: true, name: true, priceCents: true },
          orderBy: (s, { asc }) => [asc(s.name)],
        }),
        db.query.products.findMany({
          where: eq(products.tenantId, ctx.tenantId),
          columns: { id: true, name: true, priceCents: true },
          orderBy: (p, { asc }) => [asc(p.name)],
        }),
        db.query.clients.findMany({
          where: eq(clients.tenantId, ctx.tenantId),
          columns: { id: true, name: true },
          orderBy: (c, { asc }) => [asc(c.name)],
        }),
      ])
    : [[], [], []];

  return (
    <PageMain>
      <section className="w-full">
        <div className="mb-6">
          <h1 className="m-0 text-2xl font-extrabold text-900 md:text-3xl">
            Cierre de caja
          </h1>

          <p className="m-0 mt-2 max-w-2xl text-sm leading-6 text-color-secondary md:text-base">
            Consulta ventas cerradas, totales del día y pagos por método.
          </p>
        </div>

        <div className="space-y-6">
          <Card
            className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)] backdrop-blur-xl"
            pt={{
              body: { className: "p-0" },
              content: { className: "p-0" },
            }}
          >
            <div className="px-5 py-5">
              <h2 className="m-0 text-lg font-extrabold text-900">Filtros</h2>
              <p className="m-0 mt-1 text-sm text-color-secondary">
                Selecciona una fecha y sede para revisar el cierre.
              </p>
            </div>

            <div className="grid! gap-5 px-5 pb-5 lg:grid-cols-[minmax(0,720px)_220px]! lg:items-end">
              <form className="grid! gap-4 md:grid-cols-[220px_160px_120px]!">
                <FormField label="Fecha">
                  <PrimeCalendarField
                    name="date"
                    defaultValue={date}
                    className="w-full"
                    placeholder="DD/MM/AAAA"
                  />
                </FormField>

                <FormField label="Sede">
                  <PrimeDropdownField
                    name="locationId"
                    options={locationList.map((l) => ({
                      label: l.name,
                      value: l.id,
                    }))}
                    defaultValue={locationId ?? ""}
                    placeholder="Sede"
                    className="w-full"
                  />
                </FormField>

                <div className="flex items-center mt-3">
                  <Button type="submit" className="w-full rounded-xl font-bold">
                    Filtrar
                  </Button>
                </div>
              </form>

              <div className="rounded-[20px] border border-border/70 bg-muted/40 px-4 py-4">
                <p className="m-0 text-sm font-semibold text-color-secondary">
                  Total del día
                </p>
                <p className="m-0 mt-2 text-3xl font-extrabold text-900">
                  {formatCOP(totalRevenue)}
                </p>
              </div>
            </div>
          </Card>

          <div className="grid! grid-cols-1! gap-4 md:grid-cols-3!">
            {Object.entries(totalsByGateway).map(([gw, amount]) => (
              <Card
                key={gw}
                className="rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)]"
              >
                <p className="m-0 text-sm font-semibold capitalize text-color-secondary">
                  {METHOD_LABEL[gw] ?? gw}
                </p>
                <p className="m-0 mt-2 text-2xl font-extrabold text-900">
                  {formatCOP(amount)}
                </p>
              </Card>
            ))}
          </div>

          <Card
            className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)] backdrop-blur-xl"
            pt={{
              body: { className: "p-0" },
              content: { className: "p-0" },
            }}
          >
            <div className="border-b border-border/70 px-5 py-5">
              <h2 className="m-0 text-lg font-extrabold text-900">
                Órdenes cerradas
              </h2>

              <p className="m-0 mt-1 text-sm text-color-secondary">{date}</p>
            </div>

            <p className="m-0 px-5 pt-3 text-xs text-color-secondary">Los productos del paquete cobrados aparte aparecen como movimientos propios y se suman una sola vez.</p>
            <div className="min-w-0 overflow-x-auto">
              <CierreTable
                rows={rows}
                canManage={canManage}
                defaultLocationId={locationId}
                locations={locationList.map((l) => ({ label: l.name, value: l.id }))}
                clients={clientList.map((c) => ({ label: c.name, value: c.id }))}
                services={serviceList}
                products={productList}
                labels={{
                  order: t("common.order"),
                  total: t("common.total"),
                  closedAt: t("common.close-time"),
                  empty: t("common.empty-table"),
                }}
              />
            </div>

            {rows.length === 0 && (
              <p className="m-0 px-5 py-6 text-center text-sm text-color-secondary">
                No hay órdenes cerradas para esta fecha y sede.
              </p>
            )}
          </Card>
        </div>
      </section>
    </PageMain>
  );
}
