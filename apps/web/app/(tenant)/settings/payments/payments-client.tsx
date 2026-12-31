"use client";

import { useState, useTransition } from "react";
import { Button, Dialog } from "@/lib/primereact";
import {
  setOnlinePaymentsEnabled,
  startMpConnect,
  disconnectMp,
} from "./actions";

function cop(n: number): string {
  return "$" + n.toLocaleString("es-CO");
}

export function PaymentsClient({
  enabled,
  connected,
  mpUserId,
  feePercent,
  mpConfigured,
  statusMsg,
}: {
  enabled: boolean;
  connected: boolean;
  mpUserId: string | null;
  feePercent: string;
  mpConfigured: boolean;
  statusMsg: string | null;
}) {
  const [showModal, setShowModal] = useState(false);
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const fee = parseFloat(feePercent) || 3;
  // Ejemplo con un cobro de $60.000
  const sample = 60000;
  const mpFee = Math.round(sample * 0.042); // ~3.5% + IVA
  const vsFee = Math.round(sample * (fee / 100));
  const net = sample - mpFee - vsFee;

  const handleConnect = () => {
    setError(null);
    startTransition(async () => {
      const res = await startMpConnect();
      // Si todo va bien, startMpConnect hace redirect (no retorna).
      if (res?.error) setError(res.error);
    });
  };

  const handleToggle = (next: boolean) => {
    startTransition(async () => {
      await setOnlinePaymentsEnabled(next);
    });
  };

  const handleDisconnect = () => {
    if (!confirm("¿Desconectar tu cuenta de Mercado Pago? Dejarás de recibir pagos online."))
      return;
    startTransition(async () => {
      await disconnectMp();
    });
  };

  return (
    <>
      {statusMsg === "connected" && (
        <div className="mb-4 rounded-xl border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-700">
          ✅ Tu cuenta de Mercado Pago quedó conectada. Ya puedes recibir pagos online.
        </div>
      )}
      {statusMsg === "error" && (
        <div className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          No se pudo conectar Mercado Pago. Intenta de nuevo.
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
          <div className="max-w-xl">
            <h2 className="m-0 text-xl font-extrabold" style={{ color: "var(--landing-heading)" }}>
              Pagos online
            </h2>
            <p className="m-0 mt-2 text-sm leading-6" style={{ color: "var(--landing-body)" }}>
              Permite que tus clientes paguen o dejen un anticipo al reservar. El dinero llega
              directo a <strong>tu</strong> cuenta de Mercado Pago. Reduce inasistencias y asegura
              la cita.
            </p>
          </div>
          <span
            className="shrink-0 rounded-full px-3 py-1 text-xs font-bold"
            style={{
              backgroundColor: connected
                ? "color-mix(in srgb, #16a34a 14%, transparent)"
                : "color-mix(in srgb, var(--surface-section) 80%, transparent)",
              color: connected ? "#16a34a" : "var(--landing-body)",
              border: "1px solid var(--landing-card-border)",
            }}
          >
            {connected ? "Conectado" : "Desactivado"}
          </span>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {!connected ? (
            <Button
              label="Activar pagos online"
              icon="pi pi-bolt"
              onClick={() => setShowModal(true)}
            />
          ) : (
            <>
              <Button
                label={enabled ? "Pausar cobros" : "Reanudar cobros"}
                outlined
                icon={enabled ? "pi pi-pause" : "pi pi-play"}
                disabled={busy}
                onClick={() => handleToggle(!enabled)}
              />
              <Button
                label="Ver cómo funciona"
                text
                icon="pi pi-info-circle"
                onClick={() => setShowModal(true)}
              />
              <Button
                label="Desconectar"
                outlined
                severity="danger"
                icon="pi pi-times"
                disabled={busy}
                onClick={handleDisconnect}
              />
            </>
          )}
        </div>

        {connected && (
          <p className="m-0 mt-4 text-xs" style={{ color: "var(--landing-body)" }}>
            Cuenta MP #{mpUserId} · Comisión BelliSync: {fee}% por transacción ·{" "}
            {enabled ? "cobros activos" : "cobros en pausa"}
          </p>
        )}
      </div>

      {/* Modal explicativo */}
      <Dialog
        header="Cómo funcionan los pagos online"
        visible={showModal}
        onHide={() => setShowModal(false)}
        style={{ width: "560px", maxWidth: "95vw" }}
        pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
      >
        <div className="flex flex-column gap-4">
          <ul className="m-0 flex flex-column gap-2 p-0 pl-1">
            {[
              "El dinero llega directo a TU cuenta de Mercado Pago (no a BelliSync).",
              "Conectas tu cuenta en 1 clic; puedes desconectarla cuando quieras.",
              "Solo se cobra comisión cuando tú cobras: si no hay venta, no hay comisión.",
              "El pago queda ligado automáticamente a la cita y al historial del cliente.",
            ].map((b) => (
              <li key={b} className="flex list-none items-start gap-2 text-sm" style={{ color: "var(--landing-body)" }}>
                <i className="pi pi-check-circle mt-0.5 text-green-600" />
                <span>{b}</span>
              </li>
            ))}
          </ul>

          <div className="rounded-xl border border-border/60 p-3">
            <p className="m-0 mb-2 text-xs font-bold uppercase tracking-wide" style={{ color: "var(--landing-body)" }}>
              Ejemplo de un cobro
            </p>
            <table className="w-full text-sm">
              <tbody>
                <tr>
                  <td className="py-1">Tu cliente paga</td>
                  <td className="py-1 text-right font-semibold">{cop(sample)}</td>
                </tr>
                <tr style={{ color: "var(--landing-body)" }}>
                  <td className="py-1">− Comisión Mercado Pago (~4,2%)</td>
                  <td className="py-1 text-right">−{cop(mpFee)}</td>
                </tr>
                <tr style={{ color: "var(--landing-body)" }}>
                  <td className="py-1">− Comisión BelliSync ({fee}%)</td>
                  <td className="py-1 text-right">−{cop(vsFee)}</td>
                </tr>
                <tr className="border-t border-border/60 font-extrabold" style={{ color: "var(--landing-heading)" }}>
                  <td className="py-2">Tú recibes</td>
                  <td className="py-2 text-right">≈ {cop(net)}</td>
                </tr>
              </tbody>
            </table>
            <p className="m-0 mt-2 text-[11px]" style={{ color: "var(--landing-body)" }}>
              Las comisiones se descuentan automáticamente; tú no haces nada. La tarifa de Mercado
              Pago es aproximada y la define Mercado Pago.
            </p>
          </div>

          {!mpConfigured && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-700">
              La conexión con Mercado Pago se habilitará muy pronto. Estamos terminando la
              integración.
            </div>
          )}
          {error && <p className="m-0 text-sm text-red-600">{error}</p>}

          <div className="flex justify-content-end gap-2 pt-1">
            <Button label="Cancelar" text onClick={() => setShowModal(false)} disabled={busy} />
            <Button
              label={busy ? "Conectando…" : "Conectar Mercado Pago"}
              icon="pi pi-link"
              loading={busy}
              disabled={!mpConfigured}
              onClick={handleConnect}
            />
          </div>
        </div>
      </Dialog>
    </>
  );
}
