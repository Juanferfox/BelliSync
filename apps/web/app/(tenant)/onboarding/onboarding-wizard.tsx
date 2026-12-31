"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Dropdown, InputText, Message } from "@/lib/primereact";
import { FormField, SectionTitle } from "@/components/prime/form-layout";
import { SUPPORTED_CURRENCIES, type CurrencyCode } from "@/lib/money";
import type { Locale } from "@/lib/locale";
import {
  savePreferences,
  saveBusinessInfo,
  saveFirstLocation,
  finishOnboarding,
} from "./actions";

const TOTAL_STEPS = 4;

export type OnboardingLabels = Readonly<{
  setupTitle: string;
  step: string;
  of: string;
  qPrefs: string;
  language: string;
  currency: string;
  qBusiness: string;
  businessName: string;
  businessPh: string;
  continueLabel: string;
  saving: string;
  qLocation: string;
  locationName: string;
  locationPh: string;
  inviteHintPre: string;
  inviteHintLink: string;
  inviteHintPost: string;
  goDashboard: string;
}>;

export function OnboardingWizard({
  labels,
  currentLocale,
}: Readonly<{ labels: OnboardingLabels; currentLocale: Locale }>) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Paso 1 — preferencias
  const [locale, setLocaleState] = useState<Locale>(currentLocale);
  const [currency, setCurrency] = useState<CurrencyCode>("COP");

  function handlePrefs() {
    setError(null);
    const fd = new FormData();
    fd.set("locale", locale);
    fd.set("currency", currency);
    startTransition(async () => {
      const result = await savePreferences(fd);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      // Aplica el nuevo idioma (recarga labels del servidor) y avanza.
      router.refresh();
      setStep(2);
    });
  }

  function handleBusiness(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await saveBusinessInfo(formData);
      if ("error" in result) setError(result.error);
      else setStep(3);
    });
  }

  function handleLocation(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await saveFirstLocation(formData);
      if ("error" in result) setError(result.error);
      else setStep(4);
    });
  }

  return (
    <main className="flex min-h-[80vh] items-center justify-center p-3">
      <Card className="w-full max-w-md">
        <SectionTitle>{labels.setupTitle}</SectionTitle>
        <p className="text-color-secondary m-0 text-sm">
          {labels.step} {step} {labels.of} {TOTAL_STEPS}
        </p>

        <div className="mt-4 grid! gap-3">
          {error && <Message severity="error" text={error} className="w-full" />}

          {step === 1 && (
            <div className="grid! gap-3">
              <p className="text-color-secondary m-0 text-sm">{labels.qPrefs}</p>
              <FormField label={labels.language} htmlFor="onboarding-locale">
                <Dropdown
                  inputId="onboarding-locale"
                  value={locale}
                  options={[
                    { label: "Español", value: "es" },
                    { label: "English", value: "en" },
                  ]}
                  onChange={(e) => setLocaleState(e.value as Locale)}
                  className="w-full"
                />
              </FormField>
              <FormField label={labels.currency} htmlFor="onboarding-currency">
                <Dropdown
                  inputId="onboarding-currency"
                  value={currency}
                  options={SUPPORTED_CURRENCIES.map((c) => ({ label: c.label, value: c.code }))}
                  onChange={(e) => setCurrency(e.value as CurrencyCode)}
                  className="w-full"
                />
              </FormField>
              <Button type="button" onClick={handlePrefs} disabled={isPending} className="w-full">
                {isPending ? labels.saving : labels.continueLabel}
              </Button>
            </div>
          )}

          {step === 2 && (
            <form action={handleBusiness} className="grid! gap-3">
              <p className="text-color-secondary m-0 text-sm">{labels.qBusiness}</p>
              <FormField label={labels.businessName} htmlFor="onboarding-app-name">
                <InputText
                  id="onboarding-app-name"
                  name="appName"
                  placeholder={labels.businessPh}
                  required
                  className="w-full"
                />
              </FormField>
              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? labels.saving : labels.continueLabel}
              </Button>
            </form>
          )}

          {step === 3 && (
            <form action={handleLocation} className="grid! gap-3">
              <p className="text-color-secondary m-0 text-sm">{labels.qLocation}</p>
              <FormField label={labels.locationName} htmlFor="onboarding-location-name">
                <InputText
                  id="onboarding-location-name"
                  name="name"
                  placeholder={labels.locationPh}
                  required
                  className="w-full"
                />
              </FormField>
              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? labels.saving : labels.continueLabel}
              </Button>
            </form>
          )}

          {step === 4 && (
            <div className="grid! gap-3">
              <p className="text-color-secondary m-0 text-sm">
                {labels.inviteHintPre} <strong>{labels.inviteHintLink}</strong>{" "}
                {labels.inviteHintPost}
              </p>
              <form action={finishOnboarding}>
                <Button type="submit" disabled={isPending} className="w-full">
                  {labels.goDashboard}
                </Button>
              </form>
            </div>
          )}
        </div>
      </Card>
    </main>
  );
}
