import { db, resources } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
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
import { createResource } from "./actions";
import { va } from "@/lib/utils";
import { ResourcesTable } from "./resources-table";
import { PrimeDropdownField } from "@/components/prime/dropdown-fields";

export default async function ResourcesPage() {
  const ctx = await requireFeature("resources");
  if (!ctx) return null;

  const [locale, items] = await Promise.all([
    getLocale(),
    db.query.resources.findMany({
      where: and(eq(resources.tenantId, ctx.tenantId), isNull(resources.deletedAt)),
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
  ]);
  const t = getT(locale);

  const rows = items.map((item) => ({
    id: item.id,
    name: item.name,
    type: item.type,
    isActive: item.isActive,
    activeLabel: item.isActive ? t("common.yes") : t("common.no"),
  }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={t("resources.title")} subtitle={t("resources.subtitle")} />

        <div className="mt-6 space-y-6">
          <SectionCard title={t("resources.add")}>
            <form action={va(createResource)} className="grid! gap-3">
              <FormGrid variant="filters">
                <FormField label={t("common.name")} htmlFor="resource-name">
                  <InputText id="resource-name" name="name" required className="w-full" />
                </FormField>
                <FormField label={t("common.type")}>
                  <PrimeDropdownField
                    name="type"
                    options={[
                      { label: t("resources.type.room"), value: "room" },
                      { label: t("resources.type.equipment"), value: "equipment" },
                      { label: t("resources.type.other"), value: "other" },
                    ]}
                    defaultValue="room"
                    placeholder={t("common.type")}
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

          <SectionCard
            title={t("resources.registered")}
            description={`${rows.length} ${t("nav.resources").toLowerCase()}`}
            dividedHeader
            bodyClassName="p-0"
          >
            <div className="min-w-0 overflow-x-auto">
              <ResourcesTable
                rows={rows}
                labels={{
                  name: t("common.name"),
                  type: t("common.type"),
                  active: t("common.active"),
                  actions: t("common.actions"),
                  edit: t("common.edit"),
                  delete: t("common.delete"),
                  editTitle: t("resources.edit-title"),
                  fieldName: t("common.name"),
                  fieldType: t("common.type"),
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
