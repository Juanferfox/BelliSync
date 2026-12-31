import { db, services, serviceCategories } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button, InputText } from "@/lib/primereact";
import {
  FormField,
  FormGrid,
  PageMain,
  PageHeader,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";
import { createService } from "./actions";
import { va } from "@/lib/utils";
import { getTenantMoney } from "@/lib/tenant-money";
import { ServicesTable } from "./services-table";
import { CategoryManager } from "./category-manager";

export default async function ServicesPage() {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const { money: formatCOP } = await getTenantMoney(ctx.tenantId);

  const [locale, items, categories] = await Promise.all([
    getLocale(),
    db.query.services.findMany({
      where: and(eq(services.tenantId, ctx.tenantId), isNull(services.deletedAt)),
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
    db.query.serviceCategories.findMany({
      where: eq(serviceCategories.tenantId, ctx.tenantId),
      orderBy: (c, { asc }) => [asc(c.sortOrder), asc(c.name)],
    }),
  ]);
  const t = getT(locale);

  const categoryOptions = categories.map((c) => ({ id: c.id, name: c.name }));
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  const rows = items.map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description ?? null,
    categoryId: item.categoryId ?? null,
    durationMinutes: item.durationMinutes,
    priceCents: item.priceCents,
    costCents: item.costCents,
    commissionPercent: item.commissionPercent,
    sessions: item.sessions,
    isActive: item.isActive,
    durationLabel: `${item.durationMinutes}m`,
    categoryLabel: item.categoryId ? categoryNameById.get(item.categoryId) ?? "—" : "—",
    priceLabel: formatCOP(item.priceCents),
    costLabel: formatCOP(item.costCents),
    commissionLabel: `${item.commissionPercent}%`,
    sessionsLabel: item.sessions > 1 ? `${item.sessions} ses.` : "—",
    activeLabel: item.isActive ? t("common.yes") : t("common.no"),
  }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={t("services.title")} subtitle={t("services.subtitle")} />

        <div className="mt-6 space-y-6">
          <SectionCard title={t("services.add")}>
            <form action={va(createService)} className="grid! gap-3">
              <FormGrid variant="filters">
                <FormField label={t("common.name")} htmlFor="service-name">
                  <InputText id="service-name" name="name" required className="w-full" />
                </FormField>
                <FormField label="Categoría (opcional)" htmlFor="service-category">
                  <select
                    id="service-category"
                    name="categoryId"
                    defaultValue=""
                    className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm"
                  >
                    <option value="">— Sin categoría —</option>
                    {categoryOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label={t("services.duration-min")} htmlFor="service-duration">
                  <InputText
                    id="service-duration"
                    name="durationMinutes"
                    type="number"
                    required
                    min={5}
                    className="w-full"
                  />
                </FormField>
                <FormField label={t("services.price-cents")} htmlFor="service-price">
                  <InputText
                    id="service-price"
                    name="priceCents"
                    type="number"
                    required
                    min={0}
                    className="w-full"
                  />
                </FormField>
                <FormField label={t("services.cost-cents")} htmlFor="service-cost">
                  <InputText
                    id="service-cost"
                    name="costCents"
                    type="number"
                    min={0}
                    defaultValue={0}
                    className="w-full"
                  />
                </FormField>
                <FormField label={t("services.commission-pct")} htmlFor="service-commission">
                  <InputText
                    id="service-commission"
                    name="commissionPercent"
                    type="number"
                    min={0}
                    max={100}
                    defaultValue={0}
                    className="w-full"
                  />
                </FormField>
                <FormField label="Sesiones" htmlFor="service-sessions">
                  <InputText
                    id="service-sessions"
                    name="sessions"
                    type="number"
                    min={1}
                    max={500}
                    defaultValue={1}
                    className="w-full"
                  />
                </FormField>
              </FormGrid>
              <div className="flex justify-end align-items-center">
                <Button type="submit" className="w-full sm:w-auto ml-2 mt-2">
                  {t("common.add")}
                </Button>
              </div>
            </form>
          </SectionCard>

          <SectionCard title="Categorías de servicios">
            <CategoryManager
              categories={categoryOptions}
              labels={{
                add: "Nueva categoría",
                placeholder: "Ej: Tratamientos faciales",
                empty: "Aún no hay categorías. Son opcionales: clasifican el catálogo.",
                delete: t("common.delete"),
              }}
            />
          </SectionCard>

          <SectionCard
            title={t("services.registered")}
            description={`${rows.length} ${t("nav.services").toLowerCase()}`}
            dividedHeader
            bodyClassName="p-0"
          >
            <div className="min-w-0 overflow-x-auto">
              <ServicesTable
                rows={rows}
                categories={categoryOptions}
                labels={{
                  category: "Categoría",
                  name: t("common.name"),
                  duration: t("common.duration"),
                  price: t("common.price"),
                  cost: t("services.cost-cents"),
                  commission: t("common.commission"),
                  active: t("common.active"),
                  actions: t("common.actions"),
                  edit: t("common.edit"),
                  delete: t("common.delete"),
                  editTitle: t("services.edit-title"),
                  fieldName: t("common.name"),
                  fieldDescription: t("common.description"),
                  fieldDuration: t("common.duration"),
                  fieldPrice: t("common.price"),
                  fieldCost: t("services.cost-cents"),
                  fieldCommission: t("common.commission"),
                  fieldActive: t("common.active"),
                  save: t("common.save"),
                  cancel: t("common.cancel"),
                }}
              />
            </div>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
