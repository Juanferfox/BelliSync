"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { InputText, Button, Message } from "@/lib/primereact";
import { requestPasswordReset } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
          backgroundColor: "color-mix(in srgb, var(--surface-section) 88%, transparent)",
        }}
      />

      <section className="relative z-10 w-full max-w-[430px]">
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
          <span className="text-2xl font-extrabold" style={{ color: "var(--landing-heading)" }}>
            BelliSync
          </span>
        </Link>

        <div
          className="rounded-[28px] p-5 shadow-2 backdrop-blur-xl md:p-6"
          style={{
            border: "1px solid var(--landing-card-border)",
            background: "color-mix(in srgb, var(--surface-section) 94%, transparent)",
            boxShadow: "var(--landing-form-shadow)",
          }}
        >
          {sent ? (
            <div className="text-center">
              <div className="mb-4 flex justify-content-center">
                <span
                  className="inline-flex align-items-center justify-content-center rounded-full"
                  style={{
                    width: 56,
                    height: 56,
                    background: "color-mix(in srgb, var(--primary-color) 12%, transparent)",
                  }}
                >
                  <i className="pi pi-envelope text-2xl" style={{ color: "var(--primary-color)" }} />
                </span>
              </div>
              <h1 className="m-0 text-2xl font-extrabold" style={{ color: "var(--landing-heading)" }}>
                Revisa tu correo
              </h1>
              <p className="mt-2 mb-4 text-sm leading-6" style={{ color: "var(--landing-body)" }}>
                Si ese correo tiene una cuenta, recibirás un enlace para restablecer tu contraseña.
              </p>
              <Link
                href="/sign-in"
                className="text-sm font-bold no-underline"
                style={{ color: "var(--primary-color)" }}
              >
                Volver al inicio de sesión
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-5 text-center">
                <span
                  className="mb-3 inline-flex rounded-full px-3 py-2 text-xs font-bold"
                  style={{
                    border: "1px solid var(--landing-badge-border)",
                    color: "var(--landing-heading)",
                    backgroundColor: "color-mix(in srgb, var(--surface-section) 75%, transparent)",
                  }}
                >
                  Recuperar acceso
                </span>
                <h1 className="m-0 text-3xl font-extrabold" style={{ color: "var(--landing-heading)" }}>
                  ¿Olvidaste tu contraseña?
                </h1>
                <p className="mt-2 mb-0 text-sm leading-6" style={{ color: "var(--landing-body)" }}>
                  Ingresa tu correo y te enviaremos un enlace para restablecerla.
                </p>
              </div>

              <form
                action={async (formData) => {
                  setLoading(true);
                  setError(null);
                  const email = formData.get("email") as string;
                  const { error: err } = await requestPasswordReset({
                    email,
                    redirectTo: "/reset-password",
                  });
                  if (err) {
                    setError("No se pudo enviar el correo. Intenta de nuevo.");
                  } else {
                    setSent(true);
                  }
                  setLoading(false);
                }}
                className="flex flex-column gap-3"
              >
                <div className="field mb-1">
                  <label
                    htmlFor="email"
                    className="mb-2 block text-sm font-bold"
                    style={{ color: "var(--landing-form-label)" }}
                  >
                    Email
                  </label>
                  <InputText
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="tu@email.com"
                    className="landing-form-control w-full rounded-[14px]"
                  />
                </div>

                {error && <Message severity="error" text={error} />}

                <Button
                  type="submit"
                  label={loading ? "Enviando..." : "Enviar enlace"}
                  disabled={loading}
                  className="landing-cta mt-2 w-full rounded-2xl border-none py-3 font-extrabold"
                  style={{
                    backgroundImage: "var(--landing-icon-gradient)",
                    boxShadow: "var(--landing-cta-shadow)",
                  }}
                />

                <div className="text-center">
                  <Link
                    href="/sign-in"
                    className="text-sm font-bold no-underline"
                    style={{ color: "var(--primary-color)" }}
                  >
                    Volver al inicio de sesión
                  </Link>
                </div>
              </form>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
