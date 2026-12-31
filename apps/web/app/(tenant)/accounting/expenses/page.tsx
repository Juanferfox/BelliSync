import { db, expenses, expenseCategories, suppliers } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button } from "@/lib/primereact";
import { Card } from "@/lib/primereact";
import { InputText } from "@/lib/primereact";
import { createExpense } from "./actions";
import { getTenantMoney } from "@/lib/tenant-money";
import { ExpensesTable } from "./expenses-table";
import { PrimeCalendarField } from "@/components/prime/calendar-fields";
import { PrimeDropdownField } from "@/components/prime/dropdown-fields";
import { FilterGrid, FormField, PageMain } from "@/components/prime/form-layout";

export default async function ExpensesPage() {
  const ctx = await requireFeature("accounting");
  const t = getT(await getLocale());
  if (!ctx) return null;
  const { money: formatCOP } = await getTenantMoney(ctx.tenantId);

  const [items, categories, supList] = await Promise.all([
    db.query.expenses.findMany({
      where: eq(expenses.tenantId, ctx.tenantId),
      orderBy: (t, { desc: d }) => [d(t.createdAt)],
      limit: 50,
    }),
    db.query.expenseCategories.findMany({
      where: eq(expenseCategories.tenantId, ctx.tenantId),
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
    db.query.suppliers.findMany({
      where: and(
        eq(suppliers.tenantId, ctx.tenantId),
        isNull(suppliers.deletedAt),
      ),
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
  ]);

  const totalMonth = items.reduce((s, e) => s + e.totalCents, 0);

  const rows = items.map((e) => {
    const cat = categories.find((c) => c.id === e.categoryId);
    return {
      id: e.id,
      dateLabel: e.date?.toLocaleDateString("es-CO") ?? "-",
      categoryName: cat?.name ?? "-",
      totalLabel: formatCOP(e.totalCents),
      paymentMethod: e.paymentMethod,
      description: e.description ?? null,
      // Valores crudos para el diálogo de edición:
      categoryId: e.categoryId,
      supplierId: e.supplierId ?? null,
      amountCents: e.amountCents,
      taxCents: e.taxCents,
      date: e.date ? e.date.toISOString().slice(0, 10) : "",
    };
  });

  return (
    <PageMain>
      <section className="w-full">
        <div className="mb-6">
          <h1 className="m-0 text-2xl font-extrabold text-900 md:text-3xl">
            Gastos
          </h1>
  
          <p className="m-0 mt-2 max-w-2xl text-sm leading-6 text-color-secondary md:text-base">
            Registra gastos operativos, proveedores, impuestos y método de pago.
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
            <div className="px-4 py-5">
              <h2 className="m-0 text-lg font-extrabold text-900">
                Nuevo gasto
              </h2>
  
              <p className="m-0 mt-1 text-sm text-color-secondary">
                Agrega un gasto al periodo contable actual.
              </p>
            </div>
  
            <form
              action={createExpense}
              className="grid! gap-4 px-5 pb-5 md:grid-cols-2! xl:grid-cols-[1fr_1fr_1fr_1fr_1fr_1fr_150px]!"
            >
              <FormField label="Categoría">
                <PrimeDropdownField
                  name="categoryId"
                  required
                  options={categories.map((c) => ({
                    label: c.name,
                    value: c.id,
                  }))}
                  defaultValue={categories[0]?.id ?? ""}
                  placeholder="Categoría"
                  className="w-full"
                  filter
                />
              </FormField>

              <FormField label="Proveedor">
                <PrimeDropdownField
                  name="supplierId"
                  options={[
                    { label: "— ninguno —", value: "" },
                    ...supList.map((s) => ({ label: s.name, value: s.id })),
                  ]}
                  defaultValue=""
                  placeholder="Proveedor"
                  className="w-full"
                  filter
                />
              </FormField>
  
              <FormField label="Monto (¢)" htmlFor="expense-amount">
                <InputText
                  id="expense-amount"
                  name="amountCents"
                  type="number"
                  required
                  className="w-full"
                />
              </FormField>
  
              <FormField label="IVA (¢)" htmlFor="expense-tax">
                <InputText
                  id="expense-tax"
                  name="taxCents"
                  type="number"
                  defaultValue={0}
                  className="w-full"
                />
              </FormField>
  
              <FormField label="Método">
                <PrimeDropdownField
                  name="paymentMethod"
                  options={[
                    { label: "cash", value: "cash" },
                    { label: "transfer", value: "transfer" },
                    { label: "card", value: "card" },
                    { label: "other", value: "other" },
                  ]}
                  defaultValue="cash"
                  placeholder="Método"
                  className="w-full"
                />
              </FormField>
  
              <FormField label="Fecha">
                <PrimeCalendarField
                  name="date"
                  className="w-full"
                  placeholder="DD/MM/AAAA"
                />
              </FormField>
  
              <div className="flex items-center mt-3">
                <Button type="submit" className="w-full rounded-xl font-bold">
                  Agregar
                </Button>
              </div>
            </form>
          </Card>
  
          <Card
            className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)] backdrop-blur-xl"
            pt={{
              body: { className: "p-0" },
              content: { className: "p-0" },
            }}
          >
            <div className="border-b border-border/70 px-5 py-5">
              <h2 className="m-0 text-lg font-extrabold text-900">
                Gastos registrados
              </h2>
  
              <p className="m-0 mt-1 text-sm text-color-secondary">
                Total: {formatCOP(totalMonth)}
              </p>
            </div>
  
            <div className="min-w-0 overflow-x-auto">
              <ExpensesTable
                rows={rows}
                categories={categories.map((c) => ({ label: c.name, value: c.id }))}
                suppliers={supList.map((s) => ({ label: s.name, value: s.id }))}
                labels={{
                  date: t("common.date"),
                  category: t("common.category"),
                  total: t("common.total"),
                  method: t("common.method"),
                  description: t("common.notes"),
                  empty: t("common.empty-table"),
                }}
              />
            </div>
          </Card>
        </div>
      </section>
    </PageMain>
  );
}
