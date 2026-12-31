import { listPaidPackageProducts } from "@/lib/paid-package-products";
import { db, orders, orderItems, services, products, locations, packagePayments, clientPackages } from "@vitalsync/db";
import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import {
  PageMain,
  PageHeader,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";
import { ReportFilters } from "@/components/reports/report-filters";
import { ReportTable } from "@/components/reports/report-table";
import { SalesTransactionsTable } from "./sales-transactions-table";
import { StatCard } from "@/components/reports/stat-card";
import { fmtDateTime, parseReportRange } from "@/lib/reports";
import { getTenantMoney } from "@/lib/tenant-money";

export default async function SalesReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; location?: string }>;
}) {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const { money: COP } = await getTenantMoney(ctx.tenantId);
  const sp = await searchParams;
  const range = parseReportRange(sp);

  const [locationList, orderList, pkgPayList] = await Promise.all([
    db.query.locations.findMany({
      where: eq(locations.tenantId, ctx.tenantId),
      columns: { id: true, name: true },
      orderBy: (l, { asc }) => [asc(l.name)],
    }),
    db.query.orders.findMany({
      where: and(
        eq(orders.tenantId, ctx.tenantId),
        eq(orders.status, "closed"),
        gte(orders.closedAt, range.fromUtc),
        lt(orders.closedAt, range.toUtc),
        sp.location ? eq(orders.locationId, sp.location) : undefined,
      ),
      orderBy: (o, { desc }) => [desc(o.closedAt)],
      with: { client: { columns: { name: true } } },
    }),
    db.query.packagePayments.findMany({
      where: and(
        eq(packagePayments.tenantId, ctx.tenantId),
        gte(packagePayments.paidAt, range.fromUtc),
        lt(packagePayments.paidAt, range.toUtc),
      ),
      with: {
        clientPackage: {
          with: {
            client: { columns: { name: true } },
            package: { columns: { name: true } },
          },
        },
      },
    }),
  ]);

  const paidProducts = await listPaidPackageProducts(ctx.tenantId, range.fromUtc, range.toUtc);
  const locationMap = new Map(locationList.map((l) => [l.id, l.name]));

  // ── Top servicios/productos del periodo ──────────────────────────────────
  const orderIds = orderList.map((o) => o.id);
  const items = orderIds.length
    ? await db
        .select()
        .from(orderItems)
        .where(inArray(orderItems.orderId, orderIds))
    : [];

  const svcIds = [...new Set(items.filter((i) => i.itemType === "service").map((i) => i.itemId).filter((x): x is string => !!x))];
  const prodIds = [...new Set(items.filter((i) => i.itemType === "product").map((i) => i.itemId).filter((x): x is string => !!x))];
  const [svcNames, prodNames] = await Promise.all([
    svcIds.length
      ? db.query.services.findMany({
          where: inArray(services.id, svcIds),
          columns: { id: true, name: true },
        })
      : Promise.resolve([]),
    prodIds.length
      ? db.query.products.findMany({
          where: inArray(products.id, prodIds),
          columns: { id: true, name: true },
        })
      : Promise.resolve([]),
  ]);
  const nameMap = new Map<string, string>([
    ...svcNames.map((s) => [s.id, s.name] as const),
    ...prodNames.map((p) => [p.id, p.name] as const),
  ]);

  const topMap = new Map<string, { nombre: string; tipo: string; cantidad: number; totalCents: number }>();
  for (const it of items) {
    const isCustom = it.itemType === "custom";
    const key = isCustom ? `custom:${it.description ?? it.id}` : `${it.itemType}:${it.itemId}`;
    const entry = topMap.get(key) ?? {
      nombre: isCustom
        ? (it.description ?? "Venta personalizada")
        : (nameMap.get(it.itemId ?? "") ?? "—"),
      tipo: it.itemType === "service" ? "Servicio" : it.itemType === "product" ? "Producto" : "Personalizada",
      cantidad: 0,
      totalCents: 0,
    };
    entry.cantidad += it.qty;
    entry.totalCents += it.totalCents;
    topMap.set(key, entry);
  }
  for (const product of paidProducts) {
    const key = `package_product:${product.name}`;
    const entry = topMap.get(key) ?? { nombre: product.name, tipo: "Producto de paquete", cantidad: 0, totalCents: 0 };
    entry.cantidad += product.qty; entry.totalCents += product.totalCents; topMap.set(key, entry);
  }
  const topRows = [...topMap.values()]
    .sort((a, b) => b.totalCents - a.totalCents)
    .slice(0, 15)
    .map((r) => ({
      nombre: r.nombre,
      tipo: r.tipo,
      cantidad: r.cantidad,
      total: COP(r.totalCents),
    }));

  // ── KPIs ─────────────────────────────────────────────────────────────────
  const posTotalCents = orderList.reduce((s, o) => s + o.totalCents, 0);
  const pkgTotalCents = pkgPayList.reduce((s, p) => s + p.amountCents, 0);
  const totalCents = posTotalCents + pkgTotalCents + paidProducts.reduce((sum, product) => sum + product.totalCents, 0);
  const totalTransactions = orderList.length + pkgPayList.length + paidProducts.length;
  const avgTicket = totalTransactions ? Math.round(totalCents / totalTransactions) : 0;

  // Detalle (ítems) por orden para la fila desplegable.
  const itemsByOrder = new Map<string, { nombre: string; tipo: string; cantidad: number; totalLabel: string }[]>();
  for (const it of items) {
    const arr = itemsByOrder.get(it.orderId) ?? [];
    const nombre =
      it.itemType === "custom"
        ? (it.description ?? "Venta personalizada")
        : (nameMap.get(it.itemId ?? "") ?? "—");
    arr.push({
      nombre,
      tipo: it.itemType === "service" ? "Servicio" : it.itemType === "product" ? "Producto" : "Personalizada",
      cantidad: it.qty,
      totalLabel: COP(it.totalCents),
    });
    itemsByOrder.set(it.orderId, arr);
  }

  const posRows = orderList.map((o) => ({
    _key: o.id,
    fecha: o.closedAt ? fmtDateTime(o.closedAt) : "—",
    cliente: o.client?.name ?? "Consumidor final",
    tipo: "Venta POS",
    sede: locationMap.get(o.locationId) ?? "—",
    subtotal: COP(o.subtotalCents),
    impuestos: COP(o.taxCents),
    total: COP(o.totalCents),
    items: itemsByOrder.get(o.id) ?? [],
  }));

  const abonoRows = pkgPayList.map((p) => {
    const detail: { nombre: string; tipo: string; cantidad: number; totalLabel: string }[] = [
      { nombre: `Abono — ${p.clientPackage?.package?.name ?? "Paquete"}`, tipo: "Abono", cantidad: 1, totalLabel: COP(p.amountCents) },
    ];
    return {
      _key: p.id,
      fecha: fmtDateTime(p.paidAt),
      cliente: p.clientPackage?.client?.name ?? "—",
      tipo: `Abono — ${p.clientPackage?.package?.name ?? "Paquete"}`,
      sede: "—",
      subtotal: COP(p.amountCents),
      impuestos: COP(0),
      total: COP(p.amountCents),
      items: detail,
    };
  });

  const productRows = paidProducts.map((product) => ({
    _key: product.id, fecha: fmtDateTime(product.paidAt), cliente: product.clientName,
    tipo: `Producto pagado — ${product.packageName}`, sede: "—",
    subtotal: COP(product.totalCents), impuestos: COP(0), total: COP(product.totalCents),
    items: [{ nombre: product.name, tipo: "Producto", cantidad: product.qty, totalLabel: COP(product.totalCents) }],
  }));
  const orderRows = [...posRows, ...abonoRows, ...productRows].sort((a, b) =>
    b.fecha.localeCompare(a.fecha),
  );

  return (
    <PageMain>
      <PageContainer>
        <PageHeader
          title="Reporte de ventas"
          subtitle="Órdenes cerradas del periodo, ticket promedio y lo más vendido."
        />

        <div className="mt-6 space-y-6">
          <SectionCard>
            <ReportFilters
              from={range.fromYmd}
              to={range.toYmd}
              locations={locationList.map((l) => ({ label: l.name, value: l.id }))}
            />
          </SectionCard>

          <div className="grid! grid-cols-1! gap-3 sm:grid-cols-3!">
            <StatCard label="Total facturado" value={COP(totalCents)} icon="pi-dollar" />
            <StatCard label="Transacciones" value={totalTransactions} icon="pi-shopping-cart" />
            <StatCard label="Ticket promedio" value={COP(avgTicket)} icon="pi-chart-line" />
          </div>

          <SectionCard title="Lo más vendido" dividedHeader bodyClassName="p-0">
            <div className="min-w-0 overflow-x-auto p-3">
              <ReportTable
                rows={topRows}
                fileName="reporte-top-ventas"
                columns={[
                  { key: "nombre", header: "Nombre" },
                  { key: "tipo", header: "Tipo" },
                  { key: "cantidad", header: "Cantidad" },
                  { key: "total", header: "Total" },
                ]}
              />
            </div>
          </SectionCard>

          <SectionCard title="Transacciones del periodo" dividedHeader bodyClassName="p-0">
            <div className="min-w-0 overflow-x-auto p-3">
              <SalesTransactionsTable rows={orderRows} />
            </div>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
