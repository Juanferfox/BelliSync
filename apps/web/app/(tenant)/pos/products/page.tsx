import { db, products, stockMovements } from "@vitalsync/db";
import { and, eq, isNull, max } from "drizzle-orm";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button } from "@/lib/primereact";
import { Card } from "@/lib/primereact";
import { InputText } from "@/lib/primereact";
import { FormField, FormGrid, PageMain } from "@/components/prime/form-layout";
import { PrimeCalendarField } from "@/components/prime/calendar-fields";
import { createProduct } from "./actions";
import { va } from "@/lib/utils";
import { getTenantMoney } from "@/lib/tenant-money";
import { ProductsTable } from "./products-table";
import { requireTenantAccess } from "@/lib/require-tenant-access";

export default async function ProductsPage() {
  const ctx = await requireTenantAccess();
  const { money: formatCOP } = await getTenantMoney(ctx.tenantId);
  const [locale, items, movementDates] = await Promise.all([
    getLocale(),
    db.query.products.findMany({
      where: and(eq(products.tenantId, ctx.tenantId), isNull(products.deletedAt)),
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
    db
      .select({
        productId: stockMovements.productId,
        lastMovementAt: max(stockMovements.createdAt),
      })
      .from(stockMovements)
      .where(eq(stockMovements.tenantId, ctx.tenantId))
      .groupBy(stockMovements.productId),
  ]);
  const t = getT(locale);
  const lastMovementByProduct = new Map(
    movementDates.map((movement) => [movement.productId, movement.lastMovementAt]),
  );

  const rows = items.map((item) => ({
    id: item.id,
    name: item.name,
    sku: item.sku ?? "-",
    description: item.description,
    priceLabel: formatCOP(item.priceCents),
    stockQty: item.stockQty,
    lowStockThreshold: item.lowStockThreshold,
    priceCents: item.priceCents,
    costCents: item.costCents,
    active: item.active,
    lastMovementLabel: new Intl.DateTimeFormat(locale === "es" ? "es-CO" : locale, {
      dateStyle: "medium",
    }).format(lastMovementByProduct.get(item.id) ?? item.createdAt),
  }));

  return (
    <PageMain>
      <section className="w-full">
        <div className="mb-6">
          <h1 className="m-0 text-2xl font-extrabold text-900 md:text-3xl">
            {t("products.title")}
          </h1>
  
          <p className="m-0 mt-2 max-w-2xl text-sm leading-6 text-color-secondary md:text-base">
            Administra productos, precios, costos e inventario disponible.
          </p>
        </div>
  
        <div className="space-y-6">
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
            <div className="px-4 py-5">
              <h2 className="m-0 text-lg font-extrabold text-900">
                Nuevo producto
              </h2>
  
              <p className="m-0 mt-1 text-sm text-color-secondary">
                Crea productos para venderlos desde el punto de venta.
              </p>
            </div>
  
            <form
              action={va(createProduct)}
              className="px-5 pb-5"
            >
              <FormGrid className="mb-4 xl:grid-cols-3!">
                <FormField label={t("common.name")} htmlFor="product-name">
                  <InputText id="product-name" name="name" required className="w-full" />
                </FormField>
                <FormField label={t("products.sku")} htmlFor="product-sku">
                  <InputText id="product-sku" name="sku" className="w-full" />
                </FormField>
                <FormField label="Fecha de ingreso">
                  <PrimeCalendarField name="receivedAt" className="w-full" />
                </FormField>
                <FormField label={t("products.price-cents")} htmlFor="product-price">
                  <InputText id="product-price" name="priceCents" type="number" min={0} required className="w-full" />
                </FormField>
                <FormField label={t("products.cost-cents")} htmlFor="product-cost">
                  <InputText id="product-cost" name="costCents" type="number" min={0} defaultValue={0} className="w-full" />
                </FormField>
                <FormField label={t("products.stock")} htmlFor="product-stock">
                  <InputText id="product-stock" name="stockQty" type="number" min={0} defaultValue={0} className="w-full" />
                </FormField>
                <FormField label={t("products.low-stock")} htmlFor="product-low-stock">
                  <InputText id="product-low-stock" name="lowStockThreshold" type="number" min={0} defaultValue={5} className="w-full" />
                </FormField>
                <FormField label="Descripción" htmlFor="product-description" className="xl:col-span-2">
                  <InputText id="product-description" name="description" maxLength={2000} className="w-full" />
                </FormField>
              </FormGrid>
              <div className="flex justify-end">
                <Button type="submit" className="w-full rounded-xl font-bold">
                  {t("common.add")}
                </Button>
              </div>
            </form>
          </Card>
  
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
            <div className="border-b border-border/70 px-4 py-5">
              <h2 className="m-0 text-lg font-extrabold text-900">
                Inventario
              </h2>
  
              <p className="m-0 mt-1 text-sm text-color-secondary">
                {rows.length} productos registrados
              </p>
            </div>
  
            <div className="min-w-0 overflow-x-auto">
              <ProductsTable
                rows={rows}
                labels={{
                  name: t("common.name"),
                  sku: t("products.sku"),
                  price: t("common.price"),
                  stock: t("products.stock"),
                  actions: t("common.actions"),
                  delete: t("common.delete"),
                  edit: t("products.edit"),
                  save: t("common.save"),
                  cancel: t("common.cancel"),
                  confirmTitle: t("products.delete-confirm-title"),
                  confirmBody: t("products.delete-confirm-body"),
                  confirmYes: t("products.delete-confirm-yes"),
                  confirmNo: t("products.delete-confirm-no"),
                  fieldName: t("common.name"),
                  fieldSku: t("products.sku"),
                  fieldPrice: t("common.price"),
                  fieldCost: t("products.cost-cents"),
                  fieldLowStock: t("products.low-stock"),
                }}
              />
            </div>
          </Card>
        </div>
      </section>
    </PageMain>
  );
}
