"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { InputText, Password, Button, Message } from "@/lib/primereact";
import { registerTenant } from "./actions";
import { signIn } from "@/lib/auth-client";
import { AuthLangSwitcher, useClientLocale } from "@/components/auth-lang-switcher";
import { AUTH_STRINGS } from "@/lib/auth-i18n";

export default function RegisterPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [locale, setLocale] = useClientLocale();
  const tt = AUTH_STRINGS[locale].register;

  const slug = businessName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);

  return (
    <main
      className="relative flex min-h-screen align-items-center justify-content-center overflow-hidden px-4 py-8"
      style={{
        background:
          "radial-gradient(circle at top right, color-mix(in srgb, var(--primary-color) 14%, transparent), transparent 35%), var(--surface-ground)",
      }}
    >
      <div
        className="absolute inset-0 opacity-45 md:opacity-55"
        style={{
          backgroundImage: "url('/brand/banner-mobile.png')",
          backgroundSize: "cover",
          backgroundPosition: "center bottom",
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--surface-section) 88%, transparent)",
        }}
      />

      <section className="relative z-10 w-full max-w-[460px]">
        <div className="mb-3 flex justify-end">
          <AuthLangSwitcher locale={locale} onChange={setLocale} />
        </div>
        <Link
          href="/"
          className="mb-5 flex justify-content-center align-items-center gap-2 no-underline"
        >
          <Image
            src="/brand/logo-color.png"
            alt="BelliSync"
            width={40}
            height={40}
            className="h-10 w-auto"
            priority
          />
          <span
            className="text-2xl font-extrabold"
            style={{ color: "var(--landing-heading)" }}
          >
            BelliSync
          </span>
        </Link>

        <div
          className="rounded-[28px] p-5 shadow-2 backdrop-blur-xl md:p-6"
          style={{
            border: "1px solid var(--landing-card-border)",
            background:
              "color-mix(in srgb, var(--surface-section) 94%, transparent)",
            boxShadow: "var(--landing-form-shadow)",
          }}
        >
          <div className="mb-5 text-center">
            <span
              className="mb-3 inline-flex rounded-full px-3 py-2 text-xs font-bold"
              style={{
                border: "1px solid var(--landing-badge-border)",
                color: "var(--landing-heading)",
                backgroundColor:
                  "color-mix(in srgb, var(--surface-section) 75%, transparent)",
              }}
            >
              {tt.badge}
            </span>
            <h1
              className="m-0 text-3xl font-extrabold"
              style={{ color: "var(--landing-heading)" }}
            >
              {tt.title}
            </h1>
            <p
              className="mt-2 mb-0 text-sm leading-6"
              style={{ color: "var(--landing-body)" }}
            >
              {tt.subtitle}
            </p>
          </div>

          <form
            action={async (formData) => {
              setLoading(true);
              setError(null);

              const email = formData.get("email") as string;
              const password = formData.get("password") as string;

              const result = await registerTenant(formData);

              if ("error" in result) {
                setError(result.error);
                setLoading(false);
                return;
              }

              // Sign in client-side so the session cookie is set in the browser
              // before redirecting to the subdomain dashboard.
              await signIn.email({ email, password }).catch(() => null);

              if (process.env.NODE_ENV === "production") {
                window.location.href = `https://${result.slug}.vitalsyncapp.cloud/dashboard`;
              } else {
                document.cookie = `dev-tenant-slug=${result.slug}; path=/; SameSite=Lax`;
                window.location.href = "/dashboard";
              }
            }}
            className="flex flex-column gap-3"
          >
            <div className="field mb-1">
              <label
                htmlFor="name"
                className="mb-2 block text-sm font-bold"
                style={{ color: "var(--landing-form-label)" }}
              >
                {tt.name}
              </label>
              <InputText
                id="name"
                name="name"
                required
                autoComplete="name"
                placeholder={tt.namePh}
                className="landing-form-control w-full rounded-[14px]"
              />
            </div>

            <div className="field mb-1">
              <label
                htmlFor="businessName"
                className="mb-2 block text-sm font-bold"
                style={{ color: "var(--landing-form-label)" }}
              >
                {tt.business}
              </label>
              <InputText
                id="businessName"
                name="businessName"
                required
                placeholder={tt.businessPh}
                className="landing-form-control w-full rounded-[14px]"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
              />
              {slug && (
                <p className="m-0 mt-1 text-xs" style={{ color: "var(--landing-body)" }}>
                  {tt.yourAddress}{" "}
                  <span className="font-bold" style={{ color: "var(--primary-color)" }}>
                    {slug}.vitalsyncapp.cloud
                  </span>
                </p>
              )}
            </div>

            <div className="field mb-1">
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-bold"
                style={{ color: "var(--landing-form-label)" }}
              >
                {AUTH_STRINGS[locale].email}
              </label>
              <InputText
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder={AUTH_STRINGS[locale].emailPh}
                className="landing-form-control w-full rounded-[14px]"
              />
            </div>

            <div className="field mb-1">
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-bold"
                style={{ color: "var(--landing-form-label)" }}
              >
                {AUTH_STRINGS[locale].password}
              </label>
              <Password
                inputId="password"
                name="password"
                feedback
                toggleMask
                required
                autoComplete="new-password"
                placeholder={tt.passwordPh}
                className="landing-password w-full"
                inputClassName="w-full rounded-[14px]"
              />
            </div>

            {error && <Message severity="error" text={error} className="w-full" />}

            <Button
              type="submit"
              label={loading ? tt.submitting : tt.submit}
              disabled={loading}
              className="landing-cta mt-2 w-full rounded-2xl border-none py-3 font-extrabold"
              style={{
                backgroundImage: "var(--landing-icon-gradient)",
                boxShadow: "var(--landing-cta-shadow)",
              }}
            />

            <p className="m-0 text-center text-sm" style={{ color: "var(--landing-body)" }}>
              {tt.haveAccount}{" "}
              <Link
                href="/sign-in"
                className="font-bold no-underline"
                style={{ color: "var(--primary-color)" }}
              >
                {tt.signinLink}
              </Link>
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}
