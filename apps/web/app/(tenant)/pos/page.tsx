import { db, orders, orderItems, locations, products, services, clients } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button } from "@/lib/primereact";
import { Card } from "@/lib/primereact";
import { createOrder } from "./actions";
import { PaymentPanel } from "./payment-panel";
import { va } from "@/lib/utils";
import { getTenantMoney } from "@/lib/tenant-money";
import { PosOrderItemsTable } from "./pos-order-items-table";
import { ItemSelector } from "./item-selector";
import { PrimeDropdownField } from "@/components/prime/dropdown-fields";
import { FormField, FormGrid, PageMain } from "@/components/prime/form-layout";
import { ClientSelector } from "./client-selector";

export default async function PosPage() {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const { money: formatCOP } = await getTenantMoney(ctx.tenantId);

  const [locale, openOrder, locationList, productList, serviceList, clientList] = await Promise.all([
    getLocale(),
    db.query.orders.findFirst({
      where: and(eq(orders.tenantId, ctx.tenantId), eq(orders.status, "open")),
      orderBy: (t, { desc }) => [desc(t.openedAt)],
    }),
    db.query.locations.findMany({
      where: and(eq(locations.tenantId, ctx.tenantId), isNull(locations.deletedAt)),
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
    db.query.products.findMany({
      where: and(eq(products.tenantId, ctx.tenantId), isNull(products.deletedAt)),
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
    db.query.services.findMany({
      where: and(
        eq(services.tenantId, ctx.tenantId),
        eq(services.isActive, true),
        isNull(services.deletedAt),
      ),
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
    db.query.clients.findMany({
      where: eq(clients.tenantId, ctx.tenantId),
      orderBy: (t, { asc }) => [asc(t.name)],
      columns: { id: true, name: true, phone: true },
    }),
  ]);
  const t = getT(locale);

  const items = openOrder
    ? await db.select().from(orderItems).where(eq(orderItems.orderId, openOrder.id))
    : [];

  const productMap = new Map(productList.map((p) => [p.id, p.name]));
  const serviceMap = new Map(serviceList.map((s) => [s.id, s.name]));

  const rows = items.map((it) => ({
    id: it.id,
    itemIdLabel:
      it.itemType === "custom"
        ? (it.description ?? "Venta personalizada")
        : it.itemType === "product"
          ? (productMap.get(it.itemId ?? "") ?? (it.itemId ?? "").slice(0, 8))
          : (serviceMap.get(it.itemId ?? "") ?? (it.itemId ?? "").slice(0, 8)),
    itemType: it.itemType,
    qty: it.qty,
    unitPriceLabel: formatCOP(it.unitPriceCents),
    totalLabel: formatCOP(it.totalCents),
  }));

  return (
    <PageMain className="items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]!">
      <Card
        className="
          overflow-hidden rounded-[24px]
          border border-border/70 bg-card/90
          shadow-[0_10px_30px_rgba(0,0,0,0.04)]
          backdrop-blur-xl
        "
        pt={{
          body: { className: "p-0" },
          content: { className: "p-0" },
        }}
      >
        <div className="border-b border-border/70 px-5 py-5">
          <h1 className="m-0 text-2xl font-extrabold text-900">
            {t("pos.title")}
          </h1>
  
          <p className="m-0 mt-1 text-sm text-color-secondary">
            {openOrder
              ? `${t("pos.order")} #${openOrder.id.slice(0, 8)} — ${t(
                  openOrder.status === "open" ? "pos.open" : "pos.closed",
                )}`
              : "Crea una nueva orden para iniciar una venta."}
          </p>
        </div>
  
        <div className="px-5 py-5">
          {!openOrder && (
            <form action={va(createOrder)} className="grid! gap-4">
              <FormGrid
                variant="filters"
                className="lg:grid-cols-[minmax(0,1fr)_auto]! xl:grid-cols-[minmax(0,1fr)_auto]!"
              >
                <FormField label="Sede">
                  <PrimeDropdownField
                    name="locationId"
                    options={locationList.map((l) => ({
                      label: l.name,
                      value: l.id,
                    }))}
                    defaultValue={locationList[0]?.id ?? ""}
                    placeholder="Sede"
                    className="w-full"
                  />
                </FormField>
  
                <div className="flex items-center justify-end">
                  <Button type="submit" className="w-full mt-3 rounded-xl font-bold sm:w-auto">
                    {t("pos.new-order")}
                  </Button>
                </div>
              </FormGrid>
            </form>
          )}
  
          {openOrder && (
            <div className="space-y-6">
              <div className="min-w-0 overflow-x-auto">
                <PosOrderItemsTable
                  rows={rows}
                  headers={[
                    t("pos.item"),
                    t("common.type"),
                    t("pos.qty"),
                    t("pos.unit-price"),
                    t("common.total"),
                  ]}
                  removeLabel={t("common.delete")}
                />
              </div>
  
              <div>
                <h2 className="m-0 mb-3 text-lg font-extrabold text-900">
                  Agregar ítems
                </h2>
                <ItemSelector
                  orderId={openOrder.id}
                  catalog={[
                    ...productList.map((p) => ({
                      id: p.id,
                      name: p.name,
                      type: "product" as const,
                      priceCents: p.priceCents,
                      priceLabel: formatCOP(p.priceCents),
                      stockQty: p.stockQty,
                    })),
                    ...serviceList.map((s) => ({
                      id: s.id,
                      name: s.name,
                      type: "service" as const,
                      priceCents: s.priceCents,
                      priceLabel: formatCOP(s.priceCents),
                    })),
                  ]}
                />
              </div>
            </div>
          )}
        </div>
      </Card>
  
      {openOrder && (
        <Card
          className="
            h-fit overflow-hidden rounded-[24px]
            border border-border/70 bg-card/90
            shadow-[0_10px_30px_rgba(0,0,0,0.04)]
            backdrop-blur-xl
            lg:sticky lg:top-6
          "
          pt={{
            body: { className: "p-0" },
            content: { className: "p-0" },
          }}
        >
          <div className="border-b border-border/70 px-5 py-5">
            <h2 className="m-0 text-xl font-extrabold text-900">
              {t("pos.payment")}
            </h2>
  
            <p className="m-0 mt-1 text-sm text-color-secondary">
              Resumen y pago de la orden.
            </p>
          </div>
  
          <div className="space-y-4 px-5 py-5">
            <ClientSelector
              orderId={openOrder.id}
              clients={clientList}
              currentClientId={openOrder.clientId ?? null}
            />

            <PaymentPanel
              orderId={openOrder.id}
              totalCents={openOrder.totalCents}
              // Solo se pregunta por insumos si hay servicios sueltos: los
              // ligados a una cita se descuentan al completar la cita, y una
              // venta de solo productos no consume insumos.
              hasLooseServices={items.some(
                (it) => it.itemType === "service" && !it.bookingId,
              )}
            />
          </div>
        </Card>
      )}
    </PageMain>
  );
}
