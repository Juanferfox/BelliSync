import { db, suppliers } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button } from "@/lib/primereact";
import { Card } from "@/lib/primereact";
import { InputText } from "@/lib/primereact";
import { FormField, FormGrid, PageMain } from "@/components/prime/form-layout";
import { createSupplier } from "./actions";
import { SuppliersTable } from "./suppliers-table";

export default async function SuppliersPage() {
  const ctx = await requireFeature("accounting");
  if (!ctx) return null;
  const t = getT(await getLocale());

  const items = await db.query.suppliers.findMany({
    where: and(eq(suppliers.tenantId, ctx.tenantId), isNull(suppliers.deletedAt)),
    orderBy: (t, { asc }) => [asc(t.name)],
  });

  const rows = items.map((s) => ({
    id: s.id,
    name: s.name,
    nit: s.nit ?? "-",
    email: s.email ?? "-",
    raw: {
      id: s.id,
      name: s.name,
      nit: s.nit,
      email: s.email,
      phone: s.phone,
      termsDays: s.termsDays,
    },
  }));

  return (
    <PageMain>
      <section className="w-full">
        <div className="mb-6">
          <h1 className="m-0 text-2xl font-extrabold text-900 md:text-3xl">
            Proveedores
          </h1>
  
          <p className="m-0 mt-2 max-w-2xl text-sm leading-6 text-color-secondary md:text-base">
            Administra proveedores, datos fiscales y contacto comercial.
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
                Nuevo proveedor
              </h2>
  
              <p className="m-0 mt-1 text-sm text-color-secondary">
                Registra proveedores para asociarlos a tus gastos.
              </p>
            </div>
  
            <form
              action={createSupplier}
              className="grid! gap-4 px-5 pb-5 md:grid-cols-2! xl:grid-cols-[1fr_1fr_1fr_160px]!"
            >
              <FormField label="Nombre" htmlFor="supplier-name">
                <InputText
                  id="supplier-name"
                  name="name"
                  required
                  className="w-full"
                />
              </FormField>
  
              <FormField label="NIT" htmlFor="supplier-nit">
                <InputText
                  id="supplier-nit"
                  name="nit"
                  className="w-full"
                />
              </FormField>
  
              <FormField label="Email" htmlFor="supplier-email">
                <InputText
                  id="supplier-email"
                  name="email"
                  type="email"
                  className="w-full"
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
                Lista de proveedores
              </h2>
  
              <p className="m-0 mt-1 text-sm text-color-secondary">
                {rows.length} proveedores registrados
              </p>
            </div>
  
            <div className="min-w-0 overflow-x-auto">
              <SuppliersTable rows={rows} labels={{
                name: t("common.name"),
                nit: t("common.nit"),
                email: t("common.email"),
                delete: t("common.delete"),
                empty: t("common.empty-table"),
              }} />
            </div>
          </Card>
        </div>
      </section>
    </PageMain>
  );
}
