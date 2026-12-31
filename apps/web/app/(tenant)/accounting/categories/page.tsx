import { db, expenseCategories } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button } from "@/lib/primereact";
import { Card } from "@/lib/primereact";
import { InputText } from "@/lib/primereact";
import { FormField, FormGrid, PageMain } from "@/components/prime/form-layout";
import { createCategory } from "./actions";
import { CategoriesTable } from "./categories-table";

export default async function CategoriesPage() {
  const ctx = await requireFeature("accounting");
  const t = getT(await getLocale());
  if (!ctx) return null;

  const items = await db.query.expenseCategories.findMany({
    where: eq(expenseCategories.tenantId, ctx.tenantId),
    orderBy: (t, { asc }) => [asc(t.name)],
  });

  const rows = items.map((c) => ({
    id: c.id,
    name: c.name,
    deductible: c.deductible,
    deductibleLabel: c.deductible ? "Sí" : "No",
  }));

  return (
    <PageMain>
      <section className="w-full">
        <div className="mb-6">
          <h1 className="m-0 text-2xl font-extrabold text-900 md:text-3xl">
            Categorías de gastos
          </h1>
  
          <p className="m-0 mt-2 max-w-2xl text-sm leading-6 text-color-secondary md:text-base">
            Organiza los gastos contables y define cuáles son deducibles.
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
                Nueva categoría
              </h2>
  
              <p className="m-0 mt-1 text-sm text-color-secondary">
                Crea categorías para clasificar tus gastos operativos.
              </p>
            </div>
  
            <form
              action={createCategory}
              className="grid! grid-cols-1! gap-4 px-5 pb-5 md:grid-cols-2! xl:grid-cols-[1fr_220px_160px]!"
            >
              <FormField label="Nombre" htmlFor="category-name">
                <InputText
                  id="category-name"
                  name="name"
                  required
                  placeholder="Nombre de categoría"
                  className="w-full"
                />
              </FormField>
  
              <FormField label="Opciones">
                <label className="flex h-[51px] m-0 items-center gap-3 rounded border border-border/70 px-4 text-sm font-medium">
                  <input
                    id="category-deductible"
                    type="checkbox"
                    name="deductible"
                    defaultChecked
                    className="size-4 rounded border-border"
                  />
  
                  <span>Deducible</span>
                </label>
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
                Categorías registradas
              </h2>
  
              <p className="m-0 mt-1 text-sm text-color-secondary">
                {rows.length} categorías disponibles
              </p>
            </div>
  
            <div className="min-w-0 overflow-x-auto">
              <CategoriesTable rows={rows} labels={{
                name: t("common.name"),
                deductible: t("common.deductible"),
                empty: t("common.empty-table"),
              }} />
            </div>
          </Card>
        </div>
      </section>
    </PageMain>
  );
}
