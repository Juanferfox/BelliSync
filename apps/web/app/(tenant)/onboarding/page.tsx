import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { OnboardingWizard } from "./onboarding-wizard";

export default async function OnboardingPage() {
  const locale = await getLocale();
  const t = getT(locale);

  return (
    <OnboardingWizard
      currentLocale={locale}
      labels={{
        setupTitle: t("onboarding.setup-title"),
        step: t("onboarding.step"),
        of: t("onboarding.of"),
        qPrefs: t("onboarding.q-prefs"),
        language: t("onboarding.language"),
        currency: t("onboarding.currency"),
        qBusiness: t("onboarding.q-business"),
        businessName: t("onboarding.business-name"),
        businessPh: t("onboarding.business-ph"),
        continueLabel: t("onboarding.continue"),
        saving: t("onboarding.saving"),
        qLocation: t("onboarding.q-location"),
        locationName: t("onboarding.location-name"),
        locationPh: t("onboarding.location-ph"),
        inviteHintPre: t("onboarding.invite-hint-pre"),
        inviteHintLink: t("onboarding.invite-hint-link"),
        inviteHintPost: t("onboarding.invite-hint-post"),
        goDashboard: t("onboarding.go-dashboard"),
      }}
    />
  );
}
