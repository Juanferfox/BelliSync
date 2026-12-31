"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Dropdown, InputText } from "@/lib/primereact";
import { recordPayment, sendPaymentReceipt } from "./actions";
import { useMoney } from "@/components/currency-provider";
import {
  SupplyAdjustDialog,
  type SupplyOverride,
} from "@/components/supplies/supply-adjust-dialog";

type Method = "cash" | "transfer" | "card";

const METHOD_OPTIONS = [
  { label: "Efectivo",     value: "cash"     },
  { label: "Transferencia / Nequi / Daviplata", value: "transfer" },
  { label: "Tarjeta",      value: "card"     },
];

export function PaymentPanel({
  orderId,
  totalCents,
  hasLooseServices = false,
}: {
  orderId: string;
  totalCents: number;
  hasLooseServices?: boolean;
}) {
  const router = useRouter();
  const money = useMoney();
  const [method, setMethod]        = useState<Method>("cash");
  const [amountOverride, setAmountOverride] = useState<{
    orderId: string; totalCents: number; value: string;
  } | null>(null);
  const amount = amountOverride?.orderId === orderId && amountOverride.totalCents === totalCents
    ? amountOverride.value
    : String(totalCents);
  const [reference, setReference]  = useState("");
  const [error, setError]          = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Estado posterior al cobro
  const [paid, setPaid]            = useState(false);
  const [receiptMsg, setReceiptMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [sending, startSending]    = useTransition();
  const [supplyOpen, setSupplyOpen] = useState(false);

  const pay = (supplyOverrides: SupplyOverride[] | null) => {
    const cents = Number(amount);
    startTransition(async () => {
      const res = await recordPayment(
        orderId,
        method,
        cents,
        reference || undefined,
        supplyOverrides,
      );
      if (res && "error" in res) {
        setError(res.error);
        return;
      }
      setSupplyOpen(false);
      setPaid(true);
    });
  };

  const handlePay = () => {
    setError(null);
    const cents = Number(amount);
    if (!Number.isInteger(cents) || cents <= 0) {
      setError("Ingresa un monto válido");
      return;
    }
    // Si la venta incluye servicios sueltos, primero se confirman los insumos.
    if (hasLooseServices) {
      setSupplyOpen(true);
      return;
    }
    pay(null);
  };

  const handleSendReceipt = () => {
    setReceiptMsg(null);
    startSending(async () => {
      const res = await sendPaymentReceipt(orderId);
      if (res && "error" in res) {
        setReceiptMsg({ ok: false, text: res.error });
      } else {
        setReceiptMsg({ ok: true, text: "Recibo enviado por email ✅" });
      }
    });
  };

  // ── Vista de éxito tras el cobro ──────────────────────────────────────────────
  if (paid) {
    return (
      <div className="flex flex-column gap-5 py-2 text-center">
        <div className="rounded-[20px] bg-green-50 px-5 py-7">
          <i className="pi pi-check-circle text-4xl text-green-600" />
          <p className="m-0 mt-3 text-lg font-extrabold text-900">Pago registrado</p>
          <p className="m-0 mt-1 text-sm text-color-secondary">{money(totalCents)}</p>
        </div>

        <div className="flex flex-column gap-3">
          <Button
            label={sending ? "Enviando…" : "Enviar recibo por email"}
            icon="pi pi-envelope"
            onClick={handleSendReceipt}
            loading={sending}
            disabled={sending || receiptMsg?.ok}
            outlined
            className="w-full rounded-xl py-3 font-bold"
          />

          <a
            href={`/api/pos/receipt/${orderId}`}
            download
            className="block w-full no-underline"
          >
            <Button
              label="Descargar recibo PDF"
              icon="pi pi-download"
              outlined
              type="button"
              className="w-full rounded-xl py-3 font-bold"
            />
          </a>

          {receiptMsg && (
            <p
              className={`m-0 text-sm font-semibold ${receiptMsg.ok ? "text-green-600" : "text-red-600"}`}
            >
              {receiptMsg.text}
            </p>
          )}
        </div>

        <div className="border-top-1 surface-border pt-4">
          <Button
            label="Nueva venta"
            icon="pi pi-plus"
            onClick={() => router.refresh()}
            className="w-full rounded-xl py-3 font-bold"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Total */}
      <div className="rounded-[20px] bg-muted/40 px-4 py-4 text-center">
        <p className="m-0 text-2xl font-extrabold text-900">
          {money(totalCents)}
        </p>
        <p className="m-0 mt-1 text-xs font-semibold text-color-secondary">Total</p>
      </div>

      {/* Medio de pago */}
      <div>
        <p className="m-0 mb-1 text-xs font-semibold text-color-secondary">
          Medio de pago
        </p>
        <Dropdown
          value={method}
          options={METHOD_OPTIONS}
          onChange={(e) => setMethod(e.value)}
          className="w-full"
        />
      </div>

      {/* Monto */}
      <div>
        <p className="m-0 mb-1 text-xs font-semibold text-color-secondary">
          Monto recibido
        </p>
        <InputText
          value={amount}
          onChange={(e) => setAmountOverride({ orderId, totalCents, value: e.target.value })}
          type="number"
          min={1}
          className="w-full text-center"
        />
      </div>

      {/* Referencia — solo cuando es transferencia */}
      {method === "transfer" && (
        <div>
          <p className="m-0 mb-1 text-xs font-semibold text-color-secondary">
            Referencia / Comprobante (opcional)
          </p>
          <InputText
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Ej: 1234567890"
            className="w-full"
          />
        </div>
      )}

      {error && (
        <p className="m-0 text-sm font-semibold text-red-600">{error}</p>
      )}

      <Button
        label={pending ? "Registrando..." : "Registrar pago"}
        icon="pi pi-check-circle"
        onClick={handlePay}
        loading={pending}
        disabled={pending}
        className="w-full rounded-xl font-bold"
      />

      <SupplyAdjustDialog
        visible={supplyOpen}
        source={{ kind: "order", id: orderId }}
        title="Insumos usados en esta venta"
        confirmLabel="Registrar pago"
        pending={pending}
        onCancel={() => setSupplyOpen(false)}
        onConfirm={(overrides) => pay(overrides)}
      />
    </div>
  );
}
