import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { ChangePasswordForm } from "./change-password-form";

export default async function ChangePasswordSettingsPage() {
  const locale = await getLocale();
  const t = getT(locale);

  return (
    <ChangePasswordForm
      labels={{
        title: t("password.title"),
        subtitle: t("password.subtitle"),
        current: t("password.current"),
        currentPh: t("password.current-ph"),
        newPwd: t("password.new"),
        newPh: t("password.new-ph"),
        confirm: t("password.confirm"),
        confirmPh: t("password.confirm-ph"),
        mismatch: t("password.mismatch"),
        tooShort: t("password.too-short"),
        wrongCurrent: t("password.wrong-current"),
        updated: t("password.updated"),
        update: t("password.update"),
        saving: t("password.saving"),
        prompt: t("password.prompt"),
        weak: t("password.weak"),
        medium: t("password.medium"),
        strong: t("password.strong"),
      }}
    />
  );
}
