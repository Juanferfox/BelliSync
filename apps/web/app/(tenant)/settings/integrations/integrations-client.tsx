"use client";

import { useState, useTransition } from "react";
import { Button } from "@/lib/primereact";
import { startGoogleConnect, disconnectGoogle } from "./actions";

export function IntegrationsClient({
  googleConnected,
  googleEmail,
  googleConfigured,
  statusMsg,
}: {
  googleConnected: boolean;
  googleEmail: string | null;
  googleConfigured: boolean;
  statusMsg: string | null;
}) {
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const connect = () => {
    setError(null);
    startTransition(async () => {
      const res = await startGoogleConnect();
      if (res?.error) setError(res.error);
    });
  };

  const disconnect = () => {
    if (
      !confirm(
        "¿Desconectar Google Drive? Tus formularios subidos permanecen en tu Drive; solo se corta el acceso desde BelliSync.",
      )
    )
      return;
    startTransition(async () => {
      await disconnectGoogle();
    });
  };

  return (
    <>
      {statusMsg === "connected" && (
        <div className="mb-4 rounded-xl border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-700">
          ✅ Google Drive conectado. Ya puedes guardar formularios firmados en tu Drive.
        </div>
      )}
      {statusMsg === "error" && (
        <div className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          No se pudo conectar Google Drive. Intenta de nuevo.
        </div>
      )}

      <div
        className="relative overflow-hidden rounded-[24px] p-6"
        style={{
          border: "1px solid var(--landing-card-border)",
          background: "var(--landing-card-bg)",
          boxShadow: "var(--landing-card-shadow)",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className="flex size-12 shrink-0 items-center justify-center rounded-xl"
              style={{ background: "color-mix(in srgb, #4285F4 14%, transparent)" }}
            >
              <i className="pi pi-google text-xl" style={{ color: "#4285F4" }} />
            </div>
            <div className="max-w-xl">
              <h2
                className="m-0 text-xl font-extrabold"
                style={{ color: "var(--landing-heading)" }}
              >
                Google Drive
              </h2>
              <p className="m-0 mt-1 text-sm leading-6" style={{ color: "var(--landing-body)" }}>
                Por defecto guardamos tus archivos de forma segura en nuestro storage cifrado.
                Si prefieres que vivan en <strong>tu</strong> propio Google Drive (mayor
                privacidad y control), conéctalo aquí. Solo pediremos acceso a los archivos
                que <strong>BelliSync crea</strong>.
              </p>
            </div>
          </div>
          <span
            className="shrink-0 rounded-full px-3 py-1 text-xs font-bold"
            style={{
              backgroundColor: googleConnected
                ? "color-mix(in srgb, #16a34a 14%, transparent)"
                : "color-mix(in srgb, var(--surface-section) 80%, transparent)",
              color: googleConnected ? "#16a34a" : "var(--landing-body)",
              border: "1px solid var(--landing-card-border)",
            }}
          >
            {googleConnected ? "Conectado" : "No conectado"}
          </span>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {!googleConnected ? (
            <Button
              label="Conectar Google Drive"
              icon="pi pi-link"
              loading={busy}
              disabled={!googleConfigured || busy}
              onClick={connect}
            />
          ) : (
            <Button
              label="Desconectar"
              outlined
              severity="danger"
              icon="pi pi-times"
              loading={busy}
              onClick={disconnect}
            />
          )}
        </div>

        {googleConnected && googleEmail && (
          <p className="m-0 mt-4 text-xs" style={{ color: "var(--landing-body)" }}>
            Cuenta conectada: <strong>{googleEmail}</strong>
          </p>
        )}

        {!googleConfigured && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-700">
            La conexión con Google Drive se habilitará muy pronto. Estamos terminando la
            verificación con Google.
          </div>
        )}
        {error && <p className="m-0 mt-3 text-sm text-red-600">{error}</p>}
      </div>
    </>
  );
}
