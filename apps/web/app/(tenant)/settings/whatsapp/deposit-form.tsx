"use client";

import { useRef, useState, useTransition } from "react";
import { Button, Card, Dropdown, InputNumber, InputSwitch, InputText } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import type { BotDepositConfig } from "@/lib/agent/deposit-config";
import { removeDepositQr, updateDepositConfig, uploadDepositQr } from "./actions";

const ACCOUNT_TYPES = [
  { label: "Sin especificar", value: "" },
  { label: "Ahorros", value: "ahorros" },
  { label: "Corriente", value: "corriente" },
];

export function DepositForm({ initial }: { initial: BotDepositConfig }) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [amount, setAmount] = useState<number | null>(initial.amount || null);
  const [bankName, setBankName] = useState(initial.bankName);
  const [accountType, setAccountType] = useState<string>(initial.accountType);
  const [accountNumber, setAccountNumber] = useState(initial.accountNumber);
  const [accountHolder, setAccountHolder] = useState(initial.accountHolder);
  const [key, setKey] = useState(initial.key);
  const [phones, setPhones] = useState(initial.notifyPhones.join(", "));
  const [qrUrl, setQrUrl] = useState(initial.qrUrl);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMsg(null);
    const fd = new FormData();
    fd.set("enabled", String(enabled));
    fd.set("amount", String(amount ?? 0));
    fd.set("bankName", bankName);
    fd.set("accountType", accountType);
    fd.set("accountNumber", accountNumber);
    fd.set("accountHolder", accountHolder);
    fd.set("key", key);
    fd.set("notifyPhones", phones);
    startTransition(async () => {
      const res = await updateDepositConfig(fd);
      setMsg("error" in res ? { type: "err", text: res.error } : { type: "ok", text: "Configuración guardada." });
    });
  };

  const onQr = (file: File | undefined) => {
    if (!file) return;
    setMsg(null);
    const fd = new FormData();
    fd.set("qr", file);
    startTransition(async () => {
      const res = await uploadDepositQr(fd);
      if ("error" in res) setMsg({ type: "err", text: res.error });
      else { setQrUrl(res.url); setMsg({ type: "ok", text: "QR guardado." }); }
      if (fileRef.current) fileRef.current.value = "";
    });
  };

  const onRemoveQr = () => {
    startTransition(async () => {
      const res = await removeDepositQr();
      if ("error" in res) setMsg({ type: "err", text: res.error });
      else setQrUrl("");
    });
  };

  return (
    <Card
      className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)]"
      pt={{ body: { className: "p-0" }, content: { className: "p-0" } }}
    >
      <div className="px-5 py-5">
        <h2 className="m-0 text-lg font-extrabold text-900">Abono previo y avisos</h2>
        <p className="m-0 mt-1 text-sm text-color-secondary">
          El asistente pide un abono y el comprobante antes de agendar, y avisa a tu equipo de cada cita nueva.
        </p>
      </div>
      <form onSubmit={onSubmit} className="grid! gap-4 px-5 pb-5">
        <label className="flex items-center gap-3 text-sm font-semibold">
          <InputSwitch checked={enabled} onChange={(e) => setEnabled(!!e.value)} />
          Exigir abono antes de agendar
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Monto del abono (pesos)" htmlFor="dep-amount">
            <InputNumber inputId="dep-amount" value={amount} onValueChange={(e) => setAmount(e.value ?? null)}
              mode="decimal" useGrouping min={0} className="w-full" placeholder="30000" />
          </FormField>
          <FormField label="Banco" htmlFor="dep-bank">
            <InputText id="dep-bank" value={bankName} onChange={(e) => setBankName(e.target.value)} maxLength={60} className="w-full" />
          </FormField>
          <FormField label="Tipo de cuenta" htmlFor="dep-type">
            <Dropdown value={accountType} options={ACCOUNT_TYPES} optionLabel="label" optionValue="value"
              onChange={(e) => setAccountType(e.value ?? "")} ariaLabel="Tipo de cuenta" className="w-full" />
          </FormField>
          <FormField label="Número de cuenta" htmlFor="dep-account">
            <InputText id="dep-account" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} maxLength={30} className="w-full" inputMode="numeric" />
          </FormField>
          <FormField label="Titular" htmlFor="dep-holder">
            <InputText id="dep-holder" value={accountHolder} onChange={(e) => setAccountHolder(e.target.value)} maxLength={80} className="w-full" />
          </FormField>
          <FormField label="Llave (opcional)" htmlFor="dep-key" helpText="Bre-B, celular o correo asociado a la cuenta.">
            <InputText id="dep-key" value={key} onChange={(e) => setKey(e.target.value)} maxLength={80} className="w-full" />
          </FormField>
        </div>

        <FormField label="Código QR de pago (opcional)" helpText="PNG, JPG o WEBP, máx. 3 MB. Se envía al cliente junto a los datos de pago.">
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-border bg-muted/20 p-4">
            <div className="flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-white">
              {qrUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qrUrl} alt="QR de pago" className="h-full w-full object-contain" />
              ) : (
                <i className="pi pi-qrcode text-4xl text-color-secondary" aria-hidden="true" />
              )}
            </div>
            <div className="grid! gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={pending}
                onChange={(e) => onQr(e.target.files?.[0])}
                className="hidden"
                aria-label="Archivo del código QR"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  label={qrUrl ? "Cambiar QR" : "Subir QR"}
                  icon="pi pi-upload"
                  loading={pending}
                  disabled={pending}
                  onClick={() => fileRef.current?.click()}
                />
                {qrUrl && (
                  <Button type="button" label="Quitar" icon="pi pi-trash" severity="danger" outlined onClick={onRemoveQr} disabled={pending} />
                )}
              </div>
              <span className="text-xs text-color-secondary">
                {qrUrl ? "QR cargado. Se guarda al instante." : "Aún no hay QR cargado."}
              </span>
            </div>
          </div>
        </FormField>

        <FormField label="Números que reciben aviso de cada cita (máx. 2)" htmlFor="dep-phones"
          helpText="Con indicativo, separados por coma. Ej.: 573001234567, 573109876543. Reciben los datos de la cita y el comprobante.">
          <InputText id="dep-phones" value={phones} onChange={(e) => setPhones(e.target.value)} className="w-full" />
        </FormField>

        {msg && <p className={`m-0 text-sm ${msg.type === "ok" ? "text-green-600" : "text-red-600"}`}>{msg.text}</p>}
        <div>
          <Button type="submit" label="Guardar" icon="pi pi-check" loading={pending} disabled={pending} />
        </div>
      </form>
    </Card>
  );
}
