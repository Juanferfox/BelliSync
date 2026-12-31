"use client";

import { useState, useTransition } from "react";
import { Button, Card, Dropdown } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { SUPPORTED_CURRENCIES, formatMoney, type CurrencyCode } from "@/lib/money";
import { updateCurrency } from "./actions";

export function CurrencyForm({ initial }: { initial: CurrencyCode }) {
  const [currency, setCurrency] = useState<CurrencyCode>(initial);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMsg(null);
    const fd = new FormData();
    fd.set("currency", currency);
    startTransition(async () => {
      const res = await updateCurrency(fd);
      if ("error" in res) setMsg({ type: "err", text: res.error });
      else setMsg({ type: "ok", text: "Moneda actualizada." });
    });
  };

  // 123456 en la unidad mínima: COP → $123.456 ; USD → $1,234.56
  const sample = formatMoney(123456, currency);

  return (
    <Card
      className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)]"
      pt={{ body: { className: "p-0" }, content: { className: "p-0" } }}
    >
      <div className="px-5 py-5">
        <h2 className="m-0 text-lg font-extrabold text-900">Moneda</h2>
        <p className="m-0 mt-1 text-sm text-color-secondary">
          Moneda en la que se muestran ventas, gastos, precios y reportes.
        </p>
      </div>
      <form onSubmit={onSubmit} className="grid! gap-4 px-5 pb-5">
        <FormField label="Moneda del negocio" htmlFor="currency">
          <Dropdown
            inputId="currency"
            value={currency}
            options={SUPPORTED_CURRENCIES.map((c) => ({ label: c.label, value: c.code }))}
            onChange={(e) => setCurrency(e.value as CurrencyCode)}
            className="w-full sm:w-80"
          />
        </FormField>
        <p className="m-0 rounded-xl border border-border bg-muted/30 px-3 py-2 text-sm text-color-secondary">
          Ejemplo de formato: <span className="font-semibold text-900">{sample}</span>
        </p>
        {msg && (
          <p className={`m-0 text-sm ${msg.type === "ok" ? "text-green-600" : "text-red-600"}`}>{msg.text}</p>
        )}
        <div>
          <Button type="submit" label="Guardar" icon="pi pi-check" loading={pending} disabled={pending} />
        </div>
      </form>
    </Card>
  );
}
