import { db, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getTenantCurrency } from "@/lib/money";
import { PageMain } from "@/components/prime/form-layout";
import { CurrencyForm } from "./currency-form";

export default async function BusinessSettingsPage() {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.id, ctx.tenantId),
    columns: { settings: true },
  });
  const currency = getTenantCurrency(tenant?.settings as Record<string, unknown> | null);

  return (
    <PageMain>
      <section className="w-full">
        <div className="mb-6">
          <h1 className="m-0 text-2xl font-extrabold text-900 md:text-3xl">Negocio</h1>
          <p className="m-0 mt-2 max-w-2xl text-sm leading-6 text-color-secondary md:text-base">
            Configuración general del negocio, como la moneda.
          </p>
        </div>
        <div className="space-y-6">
          <CurrencyForm initial={currency} />
        </div>
      </section>
    </PageMain>
  );
}
