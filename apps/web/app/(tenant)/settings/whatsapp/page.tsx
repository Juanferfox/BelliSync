import { db, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { requireFeature } from "@/lib/require-feature";
import { WhatsAppPanel } from "./whatsapp-panel";
import { BotNameForm } from "./bot-name-form";
import { DepositForm } from "./deposit-form";
import { readDepositConfig } from "@/lib/agent/deposit-config";

export default async function WhatsAppSettingsPage() {
  const ctx = await requireFeature("whatsapp");
  const locale = await getLocale();
  const t = getT(locale);

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.id, ctx.tenantId),
    columns: { settings: true },
  });
  const botName =
    ((tenant?.settings as Record<string, unknown> | null)?.botName as string | undefined) ?? "";

  return (
    <div className="grid! gap-6 p-3">
      <BotNameForm initialName={botName} />
      <DepositForm initial={readDepositConfig(tenant?.settings as Record<string, unknown> | null)} />
      <WhatsAppPanel
      labels={{
        title: t("whatsapp.title"),
        subtitle: t("whatsapp.subtitle"),
        envMissing: t("whatsapp.env-missing"),
        statusConnected: t("whatsapp.status-connected"),
        statusWaiting: t("whatsapp.status-waiting"),
        statusDisconnected: t("whatsapp.status-disconnected"),
        connectedTitle: t("whatsapp.connected-title"),
        connectedNumber: t("whatsapp.connected-number"),
        connectedDesc: t("whatsapp.connected-desc"),
        disconnect: t("whatsapp.disconnect"),
        disconnecting: t("whatsapp.disconnecting"),
        qrInstructions: t("whatsapp.qr-instructions"),
        qrRefresh: t("whatsapp.qr-refresh"),
        generatingQr: t("whatsapp.generating-qr"),
        connectTitle: t("whatsapp.connect-title"),
        connectDesc: t("whatsapp.connect-desc"),
        generateQr: t("whatsapp.generate-qr"),
        starting: t("whatsapp.starting"),
        featConfTitle: t("whatsapp.feature-confirmations-title"),
        featConfDesc: t("whatsapp.feature-confirmations-desc"),
        feat24Title: t("whatsapp.feature-reminder24-title"),
        feat24Desc: t("whatsapp.feature-reminder24-desc"),
        feat2Title: t("whatsapp.feature-reminder2-title"),
        feat2Desc: t("whatsapp.feature-reminder2-desc"),
      }}
      />
    </div>
  );
}
