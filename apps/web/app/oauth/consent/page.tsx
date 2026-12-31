"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

const SCOPE_LABELS: Record<string, string> = {
  "vitalsync.read": "Consultar tu negocio (agenda, clientes, servicios, reportes)",
  "vitalsync.write": "Agendar, cancelar y reagendar citas, y crear clientes",
  openid: "Verificar tu identidad",
  profile: "Ver tu nombre y datos básicos",
  email: "Ver tu correo electrónico",
};

function describeScope(scope: string): string {
  return SCOPE_LABELS[scope] ?? scope;
}

function ConsentForm() {
  const params = useSearchParams();
  const clientId = params.get("client_id") ?? "una aplicación externa";
  const scopes = (params.get("scope") ?? "").split(/\s+/).filter(Boolean);
  const [loading, setLoading] = useState<"accept" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(accept: boolean) {
    setLoading(accept ? "accept" : "reject");
    setError(null);
    try {
      const res = await fetch("/api/auth/oauth2/consent", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accept,
          // El backend necesita la query original del authorize para continuar.
          oauth_query: window.location.search.replace(/^\?/, ""),
        }),
      });

      const data = await res.json().catch(() => ({}));
      const redirect: string | undefined =
        data?.redirectURI ?? data?.url ?? data?.redirect ?? (res.redirected ? res.url : undefined);

      if (redirect) {
        window.location.href = redirect;
        return;
      }
      if (!res.ok) {
        setError(data?.message ?? "No se pudo completar la autorización.");
        setLoading(null);
      }
    } catch {
      setError("Error de red. Intenta de nuevo.");
      setLoading(null);
    }
  }

  return (
    <div style={{ maxWidth: 460, margin: "0 auto", padding: "48px 24px", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: 22, fontWeight: 800, color: "#111", margin: "0 0 8px" }}>
        Autorizar acceso
      </h1>
      <p style={{ color: "#555", fontSize: 15, lineHeight: 1.6, margin: "0 0 20px" }}>
        <strong>{clientId}</strong> solicita acceso a tu cuenta de BelliSync para:
      </p>

      <ul style={{ listStyle: "none", padding: 0, margin: "0 0 24px" }}>
        {scopes.length === 0 && <li style={{ color: "#777" }}>Acceso básico a tu cuenta.</li>}
        {scopes.map((s) => (
          <li key={s} style={{ display: "flex", gap: 10, padding: "10px 0", borderBottom: "1px solid #eee", color: "#333", fontSize: 14 }}>
            <span style={{ color: "#006DFF", fontWeight: 700 }}>✓</span>
            {describeScope(s)}
          </li>
        ))}
      </ul>

      {error && (
        <p style={{ color: "#c0392b", fontSize: 14, margin: "0 0 16px" }}>{error}</p>
      )}

      <div style={{ display: "flex", gap: 12 }}>
        <button
          onClick={() => submit(true)}
          disabled={loading !== null}
          style={{ flex: 1, background: "#006DFF", color: "#fff", border: 0, padding: "12px 0", borderRadius: 12, fontWeight: 700, fontSize: 15, cursor: "pointer", opacity: loading ? 0.7 : 1 }}
        >
          {loading === "accept" ? "Autorizando…" : "Autorizar"}
        </button>
        <button
          onClick={() => submit(false)}
          disabled={loading !== null}
          style={{ flex: 1, background: "#f1f1f1", color: "#333", border: 0, padding: "12px 0", borderRadius: 12, fontWeight: 700, fontSize: 15, cursor: "pointer", opacity: loading ? 0.7 : 1 }}
        >
          Rechazar
        </button>
      </div>

      <p style={{ color: "#999", fontSize: 12, margin: "20px 0 0", lineHeight: 1.5 }}>
        Solo autoriza aplicaciones en las que confías. Podrás revocar el acceso desde la configuración de tu cuenta.
      </p>
    </div>
  );
}

export default function ConsentPage() {
  return (
    <Suspense fallback={null}>
      <ConsentForm />
    </Suspense>
  );
}
