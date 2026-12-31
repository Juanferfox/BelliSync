import { db, locations } from "@vitalsync/db";
import { isNull, and, eq } from "drizzle-orm";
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
import { createLocation } from "./actions";
import { va } from "@/lib/utils";
import { LocationsTable } from "./locations-table";
import { TimezoneDropdown } from "./timezone-dropdown";

export default async function LocationsPage() {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;

  const [locale, items] = await Promise.all([
    getLocale(),
    db.query.locations.findMany({
      where: and(eq(locations.tenantId, ctx.tenantId), isNull(locations.deletedAt)),
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
  ]);
  const t = getT(locale);

  const rows = items.map((item) => ({
    id: item.id,
    name: item.name,
    address: item.address ?? null,
    city: item.city ?? null,
    phone: item.phone ?? null,
    timezone: item.timezone ?? null,
    isActive: item.isActive,
    cityLabel: item.city ?? "-",
    phoneLabel: item.phone ?? "-",
    activeLabel: item.isActive ? t("common.yes") : t("common.no"),
  }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={t("locations.title")} subtitle={t("locations.subtitle")} />

        <div className="mt-6 space-y-6">
          <SectionCard title={t("locations.add")}>
            <form action={va(createLocation)} className="grid! gap-3">
              <FormGrid variant="filters">
                <FormField label={t("common.name")} htmlFor="location-name">
                  <InputText id="location-name" name="name" required className="w-full" />
                </FormField>
                <FormField label={t("common.city")} htmlFor="location-city">
                  <InputText id="location-city" name="city" className="w-full" />
                </FormField>
                <FormField label={t("common.phone")} htmlFor="location-phone">
                  <InputText id="location-phone" name="phone" className="w-full" />
                </FormField>
                <FormField label={t("locations.timezone")} htmlFor="location-timezone">
                  <TimezoneDropdown />
                </FormField>
              </FormGrid>
              <div className="flex justify-end align-items-center">
                <Button type="submit" className="w-full sm:w-auto ml-2 mt-2">
                  {t("common.add")}
                </Button>
              </div>
            </form>
          </SectionCard>

          <SectionCard
            title={t("locations.registered")}
            description={`${rows.length} ${t("nav.locations").toLowerCase()}`}
            dividedHeader
            bodyClassName="p-0"
          >
            <div className="min-w-0 overflow-x-auto">
              <LocationsTable
                rows={rows}
                labels={{
                  name: t("common.name"),
                  city: t("common.city"),
                  phone: t("common.phone"),
                  active: t("common.active"),
                  actions: t("common.actions"),
                  edit: t("common.edit"),
                  delete: t("common.delete"),
                  editTitle: t("locations.edit-title"),
                  fieldName: t("common.name"),
                  fieldAddress: t("common.address"),
                  fieldCity: t("common.city"),
                  fieldPhone: t("common.phone"),
                  fieldTimezone: t("locations.timezone"),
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
