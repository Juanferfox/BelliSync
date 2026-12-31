"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Dropdown, InputNumber, InputText } from "@/lib/primereact";
import { FormField, FormGrid } from "@/components/prime/form-layout";
import { registerSupplyConsumption } from "./actions";

export type ConsumptionSupply = {
  id: string;
  name: string;
  unit: string;
  containerLabel: string | null;
  containerSize: number | null;
  stockQty: number;
};

type Option = { label: string; value: string };

/** Una línea del lote: qué insumo y cuánto. */
type Line = { key: number; supplyId: string | null; qty: number | null };

let nextKey = 1;
const newLine = (): Line => ({ key: nextKey++, supplyId: null, qty: null });

/**
 * Gasto manual de insumos. Servicio, cliente, fecha y nota son comunes a todo
 * el registro — una misma aplicación suele gastar varios insumos —; abajo se
 * agregan tantas líneas de insumo + cantidad como haga falta.
 *
 * La cantidad se captura en ENVASES si el insumo tiene envase definido (frasco
 * de 50ml → "1 frasco" = 50ml), o en unidad base si no. La conversión es por
 * línea porque cada insumo tiene su propio envase.
 */
export function SupplyConsumptionForm({
  supplies,
  services,
  clients,
}: {
  supplies: ConsumptionSupply[];
  services: Option[];
  clients: Option[];
}) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>(() => [newLine()]);
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [consumedAt, setConsumedAt] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const supplyById = (id: string | null) =>
    id ? (supplies.find((s) => s.id === id) ?? null) : null;

  /** Convierte la cantidad de la línea a unidad base según su envase. */
  const toBase = (line: Line): number => {
    const s = supplyById(line.supplyId);
    const size = s?.containerSize ?? 0;
    return size > 0 ? (line.qty ?? 0) * size : (line.qty ?? 0);
  };

  const setLine = (key: number, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const addLine = () => setLines((prev) => [...prev, newLine()]);

  const removeLine = (key: number) =>
    setLines((prev) => (prev.length === 1 ? prev : prev.filter((l) => l.key !== key)));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const filled = lines.filter((l) => l.supplyId && (l.qty ?? 0) > 0);
    if (filled.length === 0) {
      setError("Agrega al menos un insumo con cantidad mayor a 0");
      return;
    }
    // El mismo insumo dos veces sería ambiguo: mejor que lo sumen ellos.
    const ids = filled.map((l) => l.supplyId);
    if (new Set(ids).size !== ids.length) {
      setError("Hay un insumo repetido. Únelo en una sola línea.");
      return;
    }

    startTransition(async () => {
      const res = await registerSupplyConsumption({
        lines: filled.map((l) => ({ supplyId: l.supplyId!, qtyBase: toBase(l) })),
        serviceId: serviceId || null,
        clientId: clientId || null,
        consumedAt: consumedAt || null,
        note: note.trim() || null,
      });
      if (res && "error" in res) {
        setError(String(res.error));
        return;
      }
      setLines([newLine()]);
      setServiceId(null);
      setClientId(null);
      setConsumedAt(new Date().toISOString().slice(0, 10));
      setNote("");
      router.refresh();
    });
  };

  const supplyOptions: Option[] = supplies.map((s) => ({
    label: `${s.name} · ${s.stockQty.toLocaleString("es-CO")} ${
      s.unit === "unidad" ? "und" : s.unit
    }`,
    value: s.id,
  }));

  const readyCount = lines.filter((l) => l.supplyId && (l.qty ?? 0) > 0).length;

  return (
    <form onSubmit={handleSubmit}>
      {/* Datos comunes a todo el registro */}
      <FormGrid variant="form">
        <FormField label="Servicio (opcional)" htmlFor="gc-service">
          <Dropdown
            inputId="gc-service"
            value={serviceId}
            options={services}
            onChange={(e) => setServiceId(e.value)}
            placeholder="¿En qué servicio se usó?"
            filter
            showClear
            className="w-full"
          />
        </FormField>

        <FormField label="Cliente (opcional)" htmlFor="gc-client">
          <Dropdown
            inputId="gc-client"
            value={clientId}
            options={clients}
            onChange={(e) => setClientId(e.value)}
            placeholder="¿A qué cliente se le aplicó?"
            filter
            showClear
            className="w-full"
          />
        </FormField>

        <FormField
          label="Fecha del gasto *"
          htmlFor="gc-date"
          helpText="Puedes registrar gastos de días anteriores."
        >
          <input
            id="gc-date"
            type="date"
            value={consumedAt}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setConsumedAt(e.target.value)}
            className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm"
          />
        </FormField>

        <FormField label="Nota (opcional)" htmlFor="gc-note">
          <InputText
            id="gc-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="Ej: retoque adicional"
            className="w-full"
          />
        </FormField>
      </FormGrid>

      {/* Insumos del registro */}
      <fieldset className="m-0 mt-4 rounded-xl border border-border p-3">
        <legend className="px-1 text-xs font-medium">Insumos gastados *</legend>

        <div className="flex flex-column gap-2">
          {lines.map((line, idx) => {
            const s = supplyById(line.supplyId);
            const hasContainer = !!s?.containerSize && s.containerSize > 0;
            const unitLabel = s ? (s.unit === "unidad" ? "unidades" : s.unit) : "";
            const base = toBase(line);
            const exceedsStock = !!s && base > s.stockQty;

            return (
              // En móvil la fila se apila: el nombre del insumo necesita el
              // ancho completo. Comprimido en una sola línea el desplegable
              // quedaba en ~60px y mostraba "j.." en vez de "jeringas 3ml".
              <div
                key={line.key}
                className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start"
              >
                <div className="min-w-0 sm:min-w-[14rem] sm:flex-1">
                  <Dropdown
                    inputId={`gc-supply-${line.key}`}
                    aria-label={`Insumo ${idx + 1}`}
                    value={line.supplyId}
                    options={supplyOptions}
                    onChange={(e) => setLine(line.key, { supplyId: e.value })}
                    placeholder="Seleccionar insumo"
                    filter
                    className="w-full"
                  />
                </div>

                {/* Cantidad y el botón de quitar viajan juntos: en móvil
                    comparten fila, en escritorio siguen a la derecha. */}
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1 sm:w-48 sm:flex-none">
                    <InputNumber
                      inputId={`gc-qty-${line.key}`}
                      aria-label={`Cantidad ${idx + 1}`}
                      value={line.qty}
                      onValueChange={(e) => setLine(line.key, { qty: e.value ?? null })}
                      min={0}
                      maxFractionDigits={2}
                      placeholder="0"
                      suffix={
                        hasContainer
                          ? ` ${s?.containerLabel?.trim() || "envases"}`
                          : unitLabel
                            ? ` ${unitLabel}`
                            : ""
                      }
                      className="w-full"
                    />
                    {hasContainer && (line.qty ?? 0) > 0 && (
                      <small className="text-xs text-muted-foreground">
                        = {base.toLocaleString("es-CO")} {unitLabel}
                      </small>
                    )}
                    {exceedsStock && (
                      <small className="block text-xs text-orange-600">
                        Supera el stock ({s!.stockQty.toLocaleString("es-CO")}) — quedará
                        en negativo.
                      </small>
                    )}
                  </div>

                  <Button
                    type="button"
                    text
                    severity="danger"
                    icon="pi pi-times"
                    aria-label={`Quitar insumo ${idx + 1}`}
                    disabled={lines.length === 1 || pending}
                    onClick={() => removeLine(line.key)}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3">
          <Button
            type="button"
            outlined
            size="small"
            icon="pi pi-plus"
            label="Agregar otro insumo"
            disabled={pending}
            onClick={addLine}
          />
        </div>
      </fieldset>

      {error && <p className="m-0 mt-3 text-sm text-red-600">{error}</p>}

      <div className="mt-4 flex justify-end">
        <Button
          type="submit"
          icon="pi pi-minus-circle"
          label={
            readyCount > 1 ? `Registrar ${readyCount} gastos` : "Registrar gasto"
          }
          loading={pending}
          disabled={readyCount === 0 || pending}
        />
      </div>
    </form>
  );
}
