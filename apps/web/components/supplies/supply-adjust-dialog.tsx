"use client";

import { useEffect, useState } from "react";
import { Button, Dialog, Dropdown, InputNumber, Message } from "@/lib/primereact";
import {
  getSupplyAdjustPreview,
  type SupplySource,
} from "@/app/(tenant)/supply-adjust-actions";
import type { SupplyPreviewLine } from "@/lib/supplies-consumption";

export type SupplyOverride = { supplyId: string; qty: number };

type Line = SupplyPreviewLine & { fromRecipe: boolean };

/**
 * Diálogo de ajuste de insumos al prestar un servicio.
 *
 * Precarga la receta del servicio como sugerencia y deja corregirla: una
 * clienta gasta más crema que otra y el kardex debe reflejar lo real. Si el
 * usuario confirma sin tocar nada, se descuenta exactamente la receta — el
 * comportamiento de siempre.
 */
export function SupplyAdjustDialog({
  visible,
  source,
  title,
  confirmLabel,
  onConfirm,
  onCancel,
  pending = false,
}: {
  visible: boolean;
  source: SupplySource | null;
  title: string;
  confirmLabel: string;
  onConfirm: (overrides: SupplyOverride[]) => void;
  onCancel: () => void;
  pending?: boolean;
}) {
  const [lines, setLines] = useState<Line[]>([]);
  const [catalog, setCatalog] = useState<SupplyPreviewLine[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toAdd, setToAdd] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !source) return;
    let cancelled = false;

    setLoading(true);
    setError(null);
    void (async () => {
      const res = await getSupplyAdjustPreview(source);
      if (cancelled) return;
      if ("error" in res) {
        setError(res.error);
        setLines([]);
      } else {
        setLines(res.suggested.map((l) => ({ ...l, fromRecipe: true })));
        setCatalog(res.catalog);
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, source]);

  const setQty = (supplyId: string, qty: number) => {
    setLines((prev) => prev.map((l) => (l.supplyId === supplyId ? { ...l, qty } : l)));
  };

  const remove = (supplyId: string) => {
    setLines((prev) => prev.filter((l) => l.supplyId !== supplyId));
  };

  const addSupply = () => {
    if (!toAdd) return;
    const found = catalog.find((c) => c.supplyId === toAdd);
    if (!found || lines.some((l) => l.supplyId === toAdd)) {
      setToAdd(null);
      return;
    }
    setLines((prev) => [...prev, { ...found, qty: 0, fromRecipe: false }]);
    setToAdd(null);
  };

  const unitLabel = (u: string) => (u === "unidad" ? "und" : u);

  const available = catalog.filter((c) => !lines.some((l) => l.supplyId === c.supplyId));

  return (
    <Dialog
      header={title}
      visible={visible}
      onHide={onCancel}
      style={{ width: "620px", maxWidth: "95vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      {loading && <p className="m-0 text-sm text-color-secondary">Cargando insumos…</p>}
      {error && <Message severity="error" text={error} className="w-full justify-content-start" />}

      {!loading && !error && (
        <div className="flex flex-column gap-3">
          {lines.length === 0 ? (
            <p className="m-0 text-sm text-color-secondary">
              Este servicio no tiene insumos recetados. Puedes agregar los que hayas usado.
            </p>
          ) : (
            <div className="flex flex-column gap-2">
              {lines.map((l) => {
                const short = l.qty > l.stockQty;
                return (
                  <div
                    key={l.supplyId}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="m-0 text-sm font-bold">{l.name}</p>
                      <p className="m-0 text-xs text-color-secondary">
                        Disponible: {l.stockQty.toLocaleString("es-CO")} {unitLabel(l.unit)}
                        {!l.fromRecipe && " · agregado"}
                      </p>
                    </div>
                    <InputNumber
                      value={l.qty}
                      onValueChange={(e) => setQty(l.supplyId, e.value ?? 0)}
                      min={0}
                      maxFractionDigits={2}
                      suffix={` ${unitLabel(l.unit)}`}
                      inputStyle={{ width: "8rem" }}
                      disabled={pending}
                    />
                    <Button
                      type="button"
                      text
                      severity="danger"
                      icon="pi pi-times"
                      aria-label="Quitar insumo"
                      disabled={pending}
                      onClick={() => remove(l.supplyId)}
                    />
                    {short && (
                      <span className="w-full text-xs text-orange-600">
                        Supera el stock disponible — quedará en negativo.
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {available.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Dropdown
                value={toAdd}
                options={available.map((c) => ({ label: c.name, value: c.supplyId }))}
                onChange={(e) => setToAdd(e.value)}
                placeholder="Agregar otro insumo…"
                filter
                showClear
                disabled={pending}
                className="flex-1"
              />
              <Button
                type="button"
                outlined
                icon="pi pi-plus"
                label="Agregar"
                disabled={!toAdd || pending}
                onClick={addSupply}
              />
            </div>
          )}
        </div>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" text label="Cancelar" disabled={pending} onClick={onCancel} />
        <Button
          type="button"
          icon="pi pi-check"
          label={confirmLabel}
          loading={pending}
          disabled={pending || loading}
          onClick={() =>
            onConfirm(
              lines
                .filter((l) => l.qty > 0)
                .map((l) => ({ supplyId: l.supplyId, qty: l.qty })),
            )
          }
        />
      </div>
    </Dialog>
  );
}
