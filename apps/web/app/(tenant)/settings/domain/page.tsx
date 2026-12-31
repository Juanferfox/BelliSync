import { db, tenantDomains } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button, InputText } from "@/lib/primereact";
import {
  FormField,
  PageMain,
  PageHeader,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";
import { addCustomDomain } from "./actions";
import { va } from "@/lib/utils";
import { DomainsTable } from "./domains-table";

export default async function DomainPage() {
  const ctx = await requireFeature("custom_domain");
  if (!ctx) return null;

  const [locale, domains] = await Promise.all([
    getLocale(),
    db.query.tenantDomains.findMany({
      where: eq(tenantDomains.tenantId, ctx.tenantId),
      orderBy: (t, { asc }) => [asc(t.createdAt)],
    }),
  ]);
  const t = getT(locale);

  const rows = domains.map((d) => ({
    id: d.id,
    host: d.host,
    verifiedAt: d.verifiedAt,
  }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={t("domain.title")} subtitle={t("domain.subtitle")} />

        <div className="mt-6 space-y-6">
          <SectionCard title={t("domain.add")}>
            <form
              action={va(addCustomDomain)}
              className="grid! gap-3 sm:grid-cols-[minmax(0,1fr)_auto]! sm:items-end"
            >
              <FormField label={t("nav.domain")} htmlFor="domain-host">
                <InputText
                  id="domain-host"
                  name="host"
                  placeholder="agenda.tudominio.com"
                  required
                  className="w-full"
                />
              </FormField>
              <div className="flex justify-end">
                <Button type="submit" className="w-full sm:w-auto">
                  {t("domain.add")}
                </Button>
              </div>
            </form>
            <p className="text-color-secondary mt-3 text-xs">
              {t("domain.cname-hint")} <code>cname.vitalsyncapp.cloud</code>
            </p>
          </SectionCard>

          <SectionCard
            title={t("nav.domain")}
            description={`${rows.length} ${t("nav.domain").toLowerCase()}`}
            dividedHeader
            bodyClassName="p-0"
          >
            <div className="min-w-0 overflow-x-auto">
              <DomainsTable
                rows={rows}
                labels={{
                  domain: t("nav.domain"),
                  status: t("common.status"),
                  actions: t("common.actions"),
                  verified: t("domain.verified"),
                  pending: t("domain.pending"),
                  verify: t("domain.verify"),
                  delete: t("domain.delete"),
                }}
              />
            </div>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
