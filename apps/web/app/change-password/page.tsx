"use client";

import Image from "next/image";
import { useState } from "react";
import { Password, Button, Message } from "@/lib/primereact";
import { changePassword } from "@/lib/auth-client";

export default function ChangePasswordPage() {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (done) {
    return (
      <main className="flex min-h-screen align-items-center justify-content-center px-4">
        <div className="text-center">
          <div className="mb-4 flex justify-content-center">
            <span
              className="inline-flex align-items-center justify-content-center rounded-full"
              style={{
                width: 64,
                height: 64,
                background: "hsl(var(--primary) / 0.12)",
              }}
            >
              <i className="pi pi-check text-3xl text-primary" />
            </span>
          </div>
          <h1 className="m-0 mb-2 text-2xl font-extrabold text-900">
            ¡Contraseña actualizada!
          </h1>
          <p className="m-0 mb-4 text-sm text-color-secondary">
            Tu cuenta ya está lista. Se cerraron las sesiones en los demás dispositivos.
          </p>
          <Button
            label="Ir al dashboard"
            icon="pi pi-arrow-right"
            iconPos="right"
            onClick={() => { window.location.href = "/dashboard"; }}
          />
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
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage: "url('/brand/banner-mobile.png')",
          backgroundSize: "cover",
          backgroundPosition: "center bottom",
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: "color-mix(in srgb, var(--surface-section) 90%, transparent)",
        }}
      />

      <section className="relative z-10 w-full max-w-[430px]">
        <div className="mb-5 flex justify-content-center">
          <Image src="/brand/logo-color.png" alt="BelliSync" width={40} height={40} className="h-10 w-auto" priority />
        </div>

        <div
          className="rounded-[28px] p-5 shadow-2 backdrop-blur-xl md:p-6"
          style={{
            border: "1px solid var(--landing-card-border)",
            background: "color-mix(in srgb, var(--surface-section) 94%, transparent)",
            boxShadow: "var(--landing-form-shadow)",
          }}
        >
          <div className="mb-5 text-center">
            <span
              className="mb-3 inline-flex rounded-full px-3 py-2 text-xs font-bold"
              style={{
                border: "1px solid var(--landing-badge-border)",
                color: "var(--landing-heading)",
                backgroundColor: "color-mix(in srgb, var(--surface-section) 75%, transparent)",
              }}
            >
              Configuración inicial
            </span>
            <h1 className="m-0 text-2xl font-extrabold" style={{ color: "var(--landing-heading)" }}>
              Cambia tu contraseña
            </h1>
            <p className="mt-2 mb-0 text-sm leading-6" style={{ color: "var(--landing-body)" }}>
              Por seguridad, debes establecer una contraseña personal antes de continuar.
            </p>
          </div>

          <form
            action={async (formData) => {
              setLoading(true);
              setError(null);
              const currentPassword = formData.get("currentPassword") as string;
              const newPassword = formData.get("newPassword") as string;
              const confirm = formData.get("confirm") as string;

              if (newPassword !== confirm) {
                setError("Las contraseñas no coinciden.");
                setLoading(false);
                return;
              }
              if (newPassword.length < 8) {
                setError("La contraseña debe tener al menos 8 caracteres.");
                setLoading(false);
                return;
              }

              const { error: err } = await changePassword({
                currentPassword,
                newPassword,
                revokeOtherSessions: true,
              });

              if (err) {
                setError("Contraseña actual incorrecta o error al actualizar.");
              } else {
                // Clear mustChangePassword flag via server action
                const res = await fetch("/api/auth/clear-must-change", { method: "POST" });
                if (res.ok) setDone(true);
                else setError("Error al actualizar. Intenta de nuevo.");
              }
              setLoading(false);
            }}
            className="flex flex-column gap-3"
          >
            <div className="field mb-1">
              <label htmlFor="currentPassword" className="mb-2 block text-sm font-bold" style={{ color: "var(--landing-form-label)" }}>
                Contraseña temporal
              </label>
              <Password
                inputId="currentPassword"
                name="currentPassword"
                required
                feedback={false}
                toggleMask
                placeholder="La que te dieron"
                className="landing-password w-full"
                inputClassName="w-full rounded-[14px]"
              />
            </div>

            <div className="field mb-1">
              <label htmlFor="newPassword" className="mb-2 block text-sm font-bold" style={{ color: "var(--landing-form-label)" }}>
                Nueva contraseña
              </label>
              <Password
                inputId="newPassword"
                name="newPassword"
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
              <label htmlFor="confirm" className="mb-2 block text-sm font-bold" style={{ color: "var(--landing-form-label)" }}>
                Confirmar contraseña
              </label>
              <Password
                inputId="confirm"
                name="confirm"
                required
                feedback={false}
                toggleMask
                placeholder="Repite tu nueva contraseña"
                className="landing-password w-full"
                inputClassName="w-full rounded-[14px]"
              />
            </div>

            {error && <Message severity="error" text={error} />}

            <Button
              type="submit"
              label={loading ? "Guardando..." : "Establecer contraseña"}
              disabled={loading}
              className="landing-cta mt-2 w-full rounded-2xl border-none py-3 font-extrabold"
              style={{
                backgroundImage: "var(--landing-icon-gradient)",
                boxShadow: "var(--landing-cta-shadow)",
              }}
            />
          </form>
        </div>
      </section>
    </main>
  );
}
