import { requireFeature } from "@/lib/require-feature";
import { getTenantBranding } from "@/lib/theme";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import {
  PageMain,
  PageHeader,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";
import { BrandingEditor } from "./BrandingEditor";

export default async function BrandingPage() {
  const ctx = await requireFeature("branding");
  if (!ctx) return null;

  const [branding, locale] = await Promise.all([
    getTenantBranding(ctx.tenantId),
    getLocale(),
  ]);
  const t = getT(locale);

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={t("nav.branding")} subtitle={t("branding.subtitle")} />

        <div className="mt-6">
          <SectionCard>
            <BrandingEditor branding={branding} />
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
