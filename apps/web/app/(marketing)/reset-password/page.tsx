"use client";

import Image from "next/image";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Password, Button, Message } from "@/lib/primereact";
import { resetPassword } from "@/lib/auth-client";

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordContent />
    </Suspense>
  );
}

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!token) {
    return (
      <main className="flex min-h-screen align-items-center justify-content-center px-4">
        <div className="text-center">
          <p className="text-color-secondary">Enlace inválido o expirado.</p>
          <Link href="/forgot-password" className="text-primary font-bold no-underline">
            Solicitar uno nuevo
          </Link>
        </div>
      </main>
    );
  }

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
          {done ? (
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
                  <i className="pi pi-check text-2xl" style={{ color: "var(--primary-color)" }} />
                </span>
              </div>
              <h1 className="m-0 text-2xl font-extrabold" style={{ color: "var(--landing-heading)" }}>
                ¡Contraseña actualizada!
              </h1>
              <p className="mt-2 mb-4 text-sm leading-6" style={{ color: "var(--landing-body)" }}>
                Ya puedes iniciar sesión con tu nueva contraseña.
              </p>
              <Link
                href="/sign-in"
                className="landing-cta inline-block rounded-2xl border-none px-6 py-3 text-sm font-extrabold no-underline text-white"
                style={{ backgroundImage: "var(--landing-icon-gradient)" }}
              >
                Iniciar sesión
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
                  Nueva contraseña
                </span>
                <h1 className="m-0 text-3xl font-extrabold" style={{ color: "var(--landing-heading)" }}>
                  Restablecer contraseña
                </h1>
                <p className="mt-2 mb-0 text-sm leading-6" style={{ color: "var(--landing-body)" }}>
                  Elige una contraseña segura para tu cuenta.
                </p>
              </div>

              <form
                action={async (formData) => {
                  setLoading(true);
                  setError(null);
                  const password = formData.get("password") as string;
                  const confirm = formData.get("confirm") as string;
                  if (password !== confirm) {
                    setError("Las contraseñas no coinciden.");
                    setLoading(false);
                    return;
                  }
                  const { error: err } = await resetPassword({ newPassword: password, token });
                  if (err) {
                    setError("El enlace expiró o es inválido. Solicita uno nuevo.");
                  } else {
                    setDone(true);
                  }
                  setLoading(false);
                }}
                className="flex flex-column gap-3"
              >
                <div className="field mb-1">
                  <label
                    htmlFor="password"
                    className="mb-2 block text-sm font-bold"
                    style={{ color: "var(--landing-form-label)" }}
                  >
                    Nueva contraseña
                  </label>
                  <Password
                    inputId="password"
                    name="password"
                    required
                    toggleMask
                    minLength={8}
                    placeholder="Mínimo 8 caracteres"
                    className="landing-password w-full"
                    inputClassName="w-full rounded-[14px]"
                    promptLabel="Ingresa una contraseña"
                    weakLabel="Débil"
                    mediumLabel="Media"
                    strongLabel="Fuerte"
                  />
                </div>

                <div className="field mb-1">
                  <label
                    htmlFor="confirm"
                    className="mb-2 block text-sm font-bold"
                    style={{ color: "var(--landing-form-label)" }}
                  >
                    Confirmar contraseña
                  </label>
                  <Password
                    inputId="confirm"
                    name="confirm"
                    required
                    feedback={false}
                    toggleMask
                    placeholder="Repite tu contraseña"
                    className="landing-password w-full"
                    inputClassName="w-full rounded-[14px]"
                  />
                </div>

                {error && <Message severity="error" text={error} />}

                <Button
                  type="submit"
                  label={loading ? "Guardando..." : "Guardar contraseña"}
                  disabled={loading}
                  className="landing-cta mt-2 w-full rounded-2xl border-none py-3 font-extrabold"
                  style={{
                    backgroundImage: "var(--landing-icon-gradient)",
                    boxShadow: "var(--landing-cta-shadow)",
                  }}
                />
              </form>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
