import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { getPaymentSettings, isMpConnected } from "@/lib/payment-settings";
import {
  PageMain,
  PageHeader,
  PageContainer,
} from "@/components/prime/form-layout";
import { PaymentsClient } from "./payments-client";

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ mp?: string }>;
}) {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;

  const [locale, settings, sp] = await Promise.all([
    getLocale(),
    getPaymentSettings(ctx.tenantId),
    searchParams,
  ]);
  const t = getT(locale);

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={t("payments.title")} subtitle={t("payments.subtitle")} />
        <div className="mt-6">
          <PaymentsClient
            enabled={settings?.onlinePaymentsEnabled ?? false}
            connected={isMpConnected(settings)}
            mpUserId={settings?.mpUserId ?? null}
            feePercent={settings?.marketplaceFeePercent ?? "3.00"}
            mpConfigured={!!process.env.MP_CLIENT_ID}
            statusMsg={sp?.mp ?? null}
          />
        </div>
      </PageContainer>
    </PageMain>
  );
}
