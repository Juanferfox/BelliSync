"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, Dropdown, InputNumber } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { PrimeCalendarControlled } from "@/components/prime/calendar-fields";
import { useMoney } from "@/components/currency-provider";
import { createBackdatedSale, type BackdatedSaleItem } from "../actions";

type Catalog = { id: string; name: string; priceCents: number };

const METHOD_OPTIONS = [
  { label: "Efectivo", value: "cash" },
  { label: "Transferencia", value: "transfer" },
  { label: "Tarjeta", value: "card" },
];

type Line = BackdatedSaleItem & { name: string; priceCents: number };

export function BackdatedSaleDialog({
  open,
  onClose,
  locations,
  clients,
  services,
  products,
  defaultLocationId,
}: {
  open: boolean;
  onClose: () => void;
  locations: { label: string; value: string }[];
  clients: { label: string; value: string }[];
  services: Catalog[];
  products: Catalog[];
  defaultLocationId?: string;
}) {
  const [date, setDate] = useState<string | null>(null);
  const [locationId, setLocationId] = useState(defaultLocationId ?? locations[0]?.value ?? "");
  const [clientId, setClientId] = useState<string>("");
  const [method, setMethod] = useState("cash");
  const [lines, setLines] = useState<Line[]>([]);
  const [pickValue, setPickValue] = useState<string>("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const money = useMoney();

  // Opciones combinadas: value = "service:<id>" | "product:<id>"
  const catalogOptions = [
    {
      label: "Servicios",
      items: services.map((s) => ({
        label: `${s.name} — ${money(s.priceCents)}`,
        value: `service:${s.id}`,
      })),
    },
    {
      label: "Productos",
      items: products.map((p) => ({
        label: `${p.name} — ${money(p.priceCents)}`,
        value: `product:${p.id}`,
      })),
    },
  ];

  const addLine = () => {
    if (!pickValue) return;
    const [kind, id] = pickValue.split(":") as ["service" | "product", string];
    const src = (kind === "service" ? services : products).find((x) => x.id === id);
    if (!src) return;
    const existing = lines.find((l) => l.kind === kind && l.id === id);
    if (existing) {
      setLines((ls) => ls.map((l) => (l === existing ? { ...l, qty: l.qty + 1 } : l)));
    } else {
      setLines((ls) => [...ls, { kind, id, qty: 1, name: src.name, priceCents: src.priceCents }]);
    }
    setPickValue("");
  };

  const setQty = (idx: number, qty: number) =>
    setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, qty: Math.max(1, qty || 1) } : l)));
  const removeLine = (idx: number) => setLines((ls) => ls.filter((_, i) => i !== idx));

  const total = lines.reduce((s, l) => s + l.priceCents * l.qty, 0);

  const reset = () => {
    setDate(null);
    setClientId("");
    setMethod("cash");
    setLines([]);
    setPickValue("");
    setError(null);
  };

  const onSubmit = () => {
    setError(null);
    startTransition(async () => {
      const res = await createBackdatedSale({
        dateYmd: date ?? "",
        locationId,
        clientId: clientId || null,
        method: method as "cash" | "transfer" | "card",
        items: lines.map((l) => ({ kind: l.kind, id: l.id, qty: l.qty })),
      });
      if ("error" in res) {
        setError(res.error);
        return;
      }
      reset();
      onClose();
    });
  };

  return (
    <Dialog
      header="Registrar venta pasada"
      visible={open}
      onHide={onClose}
      style={{ width: "620px", maxWidth: "96vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      <div className="grid! gap-4">
        <p className="m-0 text-sm text-color-secondary">
          Carga una venta histórica. Se registra como venta cerrada en la fecha
          elegida (no descuenta inventario, pues el stock actual ya refleja la realidad).
        </p>

        <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2!">
          <FormField label="Fecha" htmlFor="bs-date">
            <PrimeCalendarControlled value={date} onChange={setDate} className="w-full" />
          </FormField>
          <FormField label="Sede" htmlFor="bs-loc">
            <Dropdown
              inputId="bs-loc"
              value={locationId}
              options={locations}
              onChange={(e) => setLocationId(e.value as string)}
              className="w-full"
            />
          </FormField>
          <FormField label="Cliente (opcional)" htmlFor="bs-client">
            <Dropdown
              inputId="bs-client"
              value={clientId}
              options={[{ label: "— sin cliente —", value: "" }, ...clients]}
              onChange={(e) => setClientId((e.value as string) ?? "")}
              filter
              className="w-full"
            />
          </FormField>
          <FormField label="Método de pago" htmlFor="bs-method">
            <Dropdown
              inputId="bs-method"
              value={method}
              options={METHOD_OPTIONS}
              onChange={(e) => setMethod(e.value as string)}
              className="w-full"
            />
          </FormField>
        </div>

        <FormField label="Agregar ítem">
          <div className="flex gap-2">
            <Dropdown
              value={pickValue}
              options={catalogOptions}
              optionGroupLabel="label"
              optionGroupChildren="items"
              onChange={(e) => setPickValue((e.value as string) ?? "")}
              filter
              placeholder="Buscar servicio o producto…"
              className="w-full"
            />
            <Button type="button" icon="pi pi-plus" label="Agregar" onClick={addLine} disabled={!pickValue} />
          </div>
        </FormField>

        {lines.length > 0 && (
          <div className="rounded-xl border border-border">
            {lines.map((l, idx) => (
              <div
                key={`${l.kind}:${l.id}`}
                className="flex items-center gap-3 border-b border-border/60 px-3 py-2 last:border-b-0"
              >
                <span className="min-w-0 flex-1 truncate text-sm">
                  {l.name}
                  <span className="ml-2 text-xs text-color-secondary">{money(l.priceCents)}</span>
                </span>
                <InputNumber
                  value={l.qty}
                  onValueChange={(e) => setQty(idx, e.value ?? 1)}
                  min={1}
                  showButtons
                  buttonLayout="horizontal"
                  inputClassName="w-12 text-center"
                  decrementButtonClassName="p-button-text"
                  incrementButtonClassName="p-button-text"
                />
                <span className="w-24 text-right text-sm font-semibold">
                  {money(l.priceCents * l.qty)}
                </span>
                <Button
                  type="button"
                  text
                  severity="danger"
                  icon="pi pi-times"
                  aria-label="Quitar"
                  onClick={() => removeLine(idx)}
                />
              </div>
            ))}
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-sm font-semibold">Total</span>
              <span className="text-lg font-extrabold text-primary">{money(total)}</span>
            </div>
          </div>
        )}

        {error && <p className="m-0 text-sm text-red-600">{error}</p>}

        <div className="mt-1 flex justify-end gap-2">
          <Button type="button" outlined label="Cancelar" onClick={onClose} disabled={pending} />
          <Button
            type="button"
            icon="pi pi-check"
            label="Registrar venta"
            loading={pending}
            disabled={pending || !date || lines.length === 0}
            onClick={onSubmit}
          />
        </div>
      </div>
    </Dialog>
  );
}
