import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { getGoogleSettings, isDriveConnected } from "@/lib/google-settings";
import {
  PageMain,
  PageHeader,
  PageContainer,
} from "@/components/prime/form-layout";
import { IntegrationsClient } from "./integrations-client";

export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ google?: string }>;
}) {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;

  const [locale, google, sp] = await Promise.all([
    getLocale(),
    getGoogleSettings(ctx.tenantId),
    searchParams,
  ]);
  const t = getT(locale);

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={t("integrations.title")} subtitle={t("integrations.subtitle")} />
        <div className="mt-6">
          <IntegrationsClient
            googleConnected={isDriveConnected(google)}
            googleEmail={google?.googleEmail ?? null}
            googleConfigured={!!process.env.GOOGLE_CLIENT_ID}
            statusMsg={sp?.google ?? null}
          />
        </div>
      </PageContainer>
    </PageMain>
  );
}
