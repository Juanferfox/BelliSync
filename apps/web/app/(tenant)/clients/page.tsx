import { db, clients, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { tenantDefaultCountry } from "@/lib/tenant-country";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button } from "@/lib/primereact";
import { Card } from "@/lib/primereact";
import { InputText } from "@/lib/primereact";
import { FormField, PageMain } from "@/components/prime/form-layout";
import { createClient } from "./actions";
import { va } from "@/lib/utils";
import { ClientsTable } from "./clients-table";
import { COUNTRIES, getPhoneCode } from "@/lib/countries";
import { PrimeCalendarField } from "@/components/prime/calendar-fields";

export default async function ClientsPage() {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;

  const [locale, items, tenantRow] = await Promise.all([
    getLocale(),
    db.query.clients.findMany({
      where: eq(clients.tenantId, ctx.tenantId),
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
    db.query.tenants.findFirst({
      where: eq(tenants.id, ctx.tenantId),
      columns: { settings: true },
    }),
  ]);
  const t = getT(locale);
  const defaultCountry = tenantDefaultCountry(
    tenantRow?.settings as Record<string, unknown> | null,
  );

  const rows = items.map((item) => ({
    id: item.id,
    name: item.name,
    email: item.email ?? "-",
    phone: item.phone ?? "-",
    tagsLabel: (item.tags ?? []).join(", "),
    documentId: item.documentId ?? "-",
    country: item.country ?? "CO",
    city: item.city ?? "-",
    department: item.department ?? "-",
    dob: item.dob ?? null,
    _raw: {
      id: item.id,
      name: item.name,
      email: item.email ?? null,
      phone: item.phone ?? null,
      dob: item.dob ?? null,
      tags: item.tags ?? [],
      notes: item.notes ?? null,
      documentId: item.documentId ?? null,
      address: item.address ?? null,
      city: item.city ?? null,
      neighborhood: item.neighborhood ?? null,
      department: item.department ?? null,
      country: item.country ?? defaultCountry,
    },
  }));

  return (
    <PageMain>
      <section className="w-full">
        <div className="mb-6">
          <h1 className="m-0 text-2xl font-extrabold text-900 md:text-3xl">
            {t("clients.title")}
          </h1>
          <p className="m-0 mt-2 max-w-2xl text-sm leading-6 text-color-secondary md:text-base">
            Administra la información de tus clientes, datos de contacto y etiquetas.
          </p>
        </div>

        <div className="space-y-6">
          {/* FORM CARD */}
          <Card
            className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)] backdrop-blur-xl"
            pt={{ body: { className: "p-0" }, content: { className: "p-0" } }}
          >
            <div className="px-4 py-5">
              <h2 className="m-0 text-lg font-extrabold text-900">Nuevo cliente</h2>
              <p className="m-0 mt-1 text-sm text-color-secondary">
                Registra clientes rápidamente.
              </p>
            </div>

            <form
              action={va(createClient)}
              className="grid! grid-cols-1! gap-4 px-5 pb-5 md:grid-cols-2! xl:grid-cols-3!"
            >
              {/* 1. N° Documento */}
              <FormField label="N° Documento *" htmlFor="client-doc">
                <InputText id="client-doc" name="documentId" required className="w-full" />
              </FormField>

              {/* 2. Nombre */}
              <FormField label="Nombre *" htmlFor="client-name">
                <InputText id="client-name" name="name" required className="w-full" />
              </FormField>

              {/* 3. Fecha de nacimiento */}
              <FormField label="Fecha de nacimiento" htmlFor="client-dob">
                <PrimeCalendarField name="dob" placeholder="DD/MM/AAAA" />
              </FormField>

              {/* 4. Teléfono */}
              <FormField label={t("common.phone")} htmlFor="client-phone">
                <InputText id="client-phone" name="phone" className="w-full" placeholder="Ej. 3001234567" />
              </FormField>

              {/* 5. Email */}
              <FormField label={t("common.email")} htmlFor="client-email">
                <InputText id="client-email" name="email" type="email" className="w-full" />
              </FormField>

              {/* 6. País */}
              <FormField label="País *" htmlFor="client-country">
                <select
                  id="client-country"
                  name="country"
                  key={defaultCountry}
                  required
                  defaultValue={defaultCountry}
                  className="w-full h-[51px] rounded border border-[hsl(var(--border))] bg-white px-3 text-sm text-[hsl(var(--foreground))] focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring))]"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.phoneCode})
                    </option>
                  ))}
                </select>
              </FormField>

              {/* 7. Departamento */}
              <FormField label="Departamento *" htmlFor="client-dept">
                <InputText id="client-dept" name="department" required className="w-full" />
              </FormField>

              {/* 8. Ciudad */}
              <FormField label="Ciudad *" htmlFor="client-city">
                <InputText id="client-city" name="city" required className="w-full" />
              </FormField>

              {/* 9. Barrio */}
              <FormField label="Barrio (opcional)" htmlFor="client-barrio">
                <InputText id="client-barrio" name="neighborhood" className="w-full" />
              </FormField>

              {/* Dirección + Etiquetas + botón */}
              <FormField label="Dirección (opcional)" htmlFor="client-address">
                <InputText id="client-address" name="address" className="w-full" />
              </FormField>

              <FormField label={t("common.tags")} htmlFor="client-tags">
                <InputText id="client-tags" name="tags" className="w-full" placeholder="VIP, frecuente, ..." />
              </FormField>

              <div className="flex items-end mb-3">
                <Button type="submit" className="w-full rounded-xl font-bold">
                  {t("common.add")}
                </Button>
              </div>
            </form>
          </Card>

          {/* TABLE CARD */}
          <Card
            className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)] backdrop-blur-xl"
            pt={{ body: { className: "p-0" }, content: { className: "p-0" } }}
          >
            <div className="border-b border-border/70 px-4 py-5">
              <h2 className="m-0 text-lg font-extrabold text-900">Base de clientes</h2>
              <p className="m-0 mt-1 text-sm text-color-secondary">
                {rows.length} clientes registrados
              </p>
            </div>

            <div className="min-w-0 overflow-x-auto">
              <ClientsTable
                rows={rows}
                labels={{
                  name: t("common.name"),
                  email: t("common.email"),
                  phone: t("common.phone"),
                  tags: t("common.tags"),
                  actions: t("common.actions"),
                  view: t("common.view"),
                  edit: t("common.edit"),
                  delete: t("common.delete"),
                  editTitle: t("clients.edit-title"),
                  fieldName: t("common.name"),
                  fieldEmail: t("common.email"),
                  fieldPhone: t("common.phone"),
                  fieldTags: t("common.tags"),
                  fieldNotes: t("common.notes"),
                  save: t("common.save"),
                  cancel: t("common.cancel"),
                }}
              />
            </div>
          </Card>
        </div>
      </section>
    </PageMain>
  );
}
