"use client";

import { useState, useTransition } from "react";
import {
  Button,
  Column,
  DataTable,
  Dialog,
  Dropdown,
  InputNumber,
  InputText,
  RadioButton,
  Tag,
} from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { ConfirmDeleteButton } from "@/components/prime/confirm-delete-button";
import { TableToolbar } from "@/components/prime/table-toolbar";
import {
  deleteSupply,
  linkSupplyToService,
  registerSupplyMovement,
  unlinkSupplyFromService,
  updateSupply,
} from "./actions";
import { UNIT_OPTIONS } from "./supply-form";

export interface SupplyRow {
  id: string;
  name: string;
  unit: "ml" | "g" | "unidad";
  containerLabel: string | null;
  containerSize: number | null;
  stockQty: number;
  minStock: number;
  costCents: number | null;
  isActive: boolean;
  links: { serviceId: string; serviceName: string; qtyPerService: number }[];
}

const fmt = (n: number) =>
  n.toLocaleString("es-CO", { maximumFractionDigits: 2 });

/** "250 ml · 5 frascos" — siempre muestra la unidad base primero. */
function stockLabel(r: SupplyRow): string {
  const base = `${fmt(r.stockQty)} ${r.unit === "unidad" ? "und" : r.unit}`;
  if (r.containerSize && r.containerSize > 0) {
    const containers = r.stockQty / r.containerSize;
    return `${base} · ${fmt(containers)} ${r.containerLabel || "envases"}`;
  }
  return base;
}

export function SuppliesTable({
  rows,
  services,
}: {
  rows: SupplyRow[];
  services: { label: string; value: string }[];
}) {
  const [editing, setEditing] = useState<SupplyRow | null>(null);
  const [moving, setMoving] = useState<SupplyRow | null>(null);
  const [linking, setLinking] = useState<SupplyRow | null>(null);
  const [globalFilter, setGlobalFilter] = useState("");

  return (
    <>
      <TableToolbar
        globalFilter={globalFilter}
        onGlobalFilterChange={setGlobalFilter}
      />
      <DataTable
        value={rows}
        dataKey="id"
        size="small"
        responsiveLayout="scroll"
        emptyMessage="Aún no has registrado insumos"
        className="vs-table"
        globalFilter={globalFilter}
        globalFilterFields={["name"]}
        paginator={rows.length > 10}
        rows={10}
      >
        <Column field="name" sortable header="Nombre" />
        <Column
          header="Presentación"
          body={(r: SupplyRow) =>
            r.containerSize ? (
              <span className="text-sm text-color-secondary">
                {(r.containerLabel || "envase")} de {fmt(r.containerSize)}{" "}
                {r.unit === "unidad" ? "und" : r.unit}
              </span>
            ) : (
              <span className="text-sm text-color-secondary">
                {r.unit === "unidad" ? "por unidad" : `a granel (${r.unit})`}
              </span>
            )
          }
        />
        <Column
          header="Stock"
          body={(r: SupplyRow) => (
            <span className={r.stockQty <= r.minStock ? "font-bold text-red-500" : ""}>
              {stockLabel(r)}
            </span>
          )}
        />
        <Column
          header="Mínimo"
          body={(r: SupplyRow) =>
            `${fmt(r.minStock)} ${r.unit === "unidad" ? "und" : r.unit}`
          }
        />
        <Column
          header="Estado"
          body={(r: SupplyRow) =>
            !r.isActive ? (
              <Tag severity="secondary" value="Inactivo" />
            ) : r.stockQty <= r.minStock ? (
              <Tag severity="danger" value="Stock bajo" />
            ) : (
              <Tag severity="success" value="OK" />
            )
          }
        />
        <Column
          header="Servicios"
          body={(r: SupplyRow) => (
            <button
              type="button"
              onClick={() => setLinking(r)}
              className="cursor-pointer rounded-lg border-0 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/20"
            >
              {r.links.length === 0 ? "Vincular" : `${r.links.length} vinculado${r.links.length > 1 ? "s" : ""}`}
            </button>
          )}
        />
        <Column
          header="Acciones"
          body={(r: SupplyRow) => (
            <div className="flex gap-1">
              <Button
                outlined
                size="small"
                icon="pi pi-arrow-right-arrow-left"
                label="Movimiento"
                onClick={() => setMoving(r)}
              />
              <Button
                outlined
                size="small"
                icon="pi pi-pencil"
                label="Editar"
                onClick={() => setEditing(r)}
              />
              <ConfirmDeleteButton
                onConfirm={() => deleteSupply(r.id)}
                label="Eliminar"
              />
            </div>
          )}
          style={{ width: "24rem" }}
        />
      </DataTable>

      {editing && (
        <EditSupplyDialog row={editing} onClose={() => setEditing(null)} />
      )}
      {moving && (
        <MovementDialog row={moving} onClose={() => setMoving(null)} />
      )}
      {linking && (
        <LinkServicesDialog
          row={linking}
          services={services}
          onClose={() => setLinking(null)}
        />
      )}
    </>
  );
}

/* ── Editar ──────────────────────────────────────────────────────────────── */

function EditSupplyDialog({ row, onClose }: { row: SupplyRow; onClose: () => void }) {
  const [name, setName] = useState(row.name);
  const [unit, setUnit] = useState<string>(row.unit);
  const [containerLabel, setContainerLabel] = useState(row.containerLabel ?? "");
  const [containerSize, setContainerSize] = useState<number | null>(row.containerSize);
  const [minStock, setMinStock] = useState<number | null>(row.minStock);
  const [costPesos, setCostPesos] = useState<number | null>(
    row.costCents,
  );
  const [isActive, setIsActive] = useState(row.isActive);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    setError(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("name", name.trim());
      fd.set("unit", unit);
      if (containerLabel.trim()) fd.set("containerLabel", containerLabel.trim());
      if (containerSize) fd.set("containerSize", String(containerSize));
      fd.set("minStock", String(minStock ?? 0));
      if (costPesos != null) fd.set("costCents", String(Math.round(costPesos)));
      fd.set("isActive", String(isActive));

      const result = await updateSupply(row.id, fd);
      if (result && "error" in result) {
        setError(String(result.error));
        return;
      }
      onClose();
    });
  };

  return (
    <Dialog header="Editar insumo" visible onHide={onClose} style={{ width: "560px", maxWidth: "95vw" }}>
      <div className="grid! grid-cols-1! gap-3 pt-1 sm:grid-cols-2!">
        <FormField label="Nombre *" htmlFor="se-name">
          <InputText id="se-name" value={name} onChange={(e) => setName(e.target.value)} className="w-full" />
        </FormField>
        <FormField label="Unidad *" htmlFor="se-unit">
          <Dropdown inputId="se-unit" value={unit} options={UNIT_OPTIONS} onChange={(e) => setUnit(e.value)} className="w-full" />
        </FormField>
        <FormField label="Envase" htmlFor="se-clabel">
          <InputText id="se-clabel" value={containerLabel} onChange={(e) => setContainerLabel(e.target.value)} placeholder="frasco" className="w-full" />
        </FormField>
        <FormField label="Contenido del envase" htmlFor="se-csize">
          <InputNumber inputId="se-csize" value={containerSize} onValueChange={(e) => setContainerSize(e.value ?? null)} min={0} maxFractionDigits={2} className="w-full" />
        </FormField>
        <FormField label="Stock mínimo *" htmlFor="se-min">
          <InputNumber inputId="se-min" value={minStock} onValueChange={(e) => setMinStock(e.value ?? null)} min={0} maxFractionDigits={2} className="w-full" />
        </FormField>
        <FormField label="Costo por envase (COP)" htmlFor="se-cost">
          <InputNumber inputId="se-cost" value={costPesos} onValueChange={(e) => setCostPesos(e.value ?? null)} min={0} mode="currency" currency="COP" locale="es-CO" maxFractionDigits={0} className="w-full" />
        </FormField>
        <div className="sm:col-span-2! flex items-center gap-2">
          <RadioButton inputId="se-active" checked={isActive} onChange={() => setIsActive(true)} />
          <label htmlFor="se-active" className="text-sm">Activo</label>
          <RadioButton inputId="se-inactive" checked={!isActive} onChange={() => setIsActive(false)} className="ml-3" />
          <label htmlFor="se-inactive" className="text-sm">Inactivo</label>
        </div>
      </div>

      {error && <p className="m-0 mt-3 text-sm text-red-600">{error}</p>}

      <div className="mt-4 flex justify-end gap-2">
        <Button outlined label="Cancelar" onClick={onClose} disabled={pending} />
        <Button label="Guardar" icon="pi pi-check" onClick={save} loading={pending} disabled={!name.trim() || pending} />
      </div>
    </Dialog>
  );
}

/* ── Movimiento de stock ─────────────────────────────────────────────────── */

function MovementDialog({ row, onClose }: { row: SupplyRow; onClose: () => void }) {
  const [type, setType] = useState<"purchase" | "adjustment">("purchase");
  const [direction, setDirection] = useState<"in" | "out">("in");
  const [qty, setQty] = useState<number | null>(null);
  const [inContainers, setInContainers] = useState(!!row.containerSize);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const unitLabel = row.unit === "unidad" ? "und" : row.unit;
  const qtyBase =
    (qty ?? 0) * (inContainers && row.containerSize ? row.containerSize : 1);
  const delta = (type === "purchase" || direction === "in" ? 1 : -1) * qtyBase;

  const save = () => {
    if (!qty) return;
    setError(null);
    startTransition(async () => {
      const result = await registerSupplyMovement({
        supplyId: row.id,
        type,
        delta,
        note: note.trim() || null,
      });
      if (result && "error" in result) {
        setError(String(result.error));
        return;
      }
      onClose();
    });
  };

  return (
    <Dialog header={`Movimiento — ${row.name}`} visible onHide={onClose} style={{ width: "480px", maxWidth: "95vw" }}>
      <div className="flex flex-column gap-3 pt-1">
        <p className="m-0 rounded-lg bg-primary/5 px-3 py-2 text-sm text-color-secondary">
          Stock actual: <span className="font-bold text-900">{stockLabel(row)}</span>
        </p>

        <FormField label="Tipo *" htmlFor="mv-type">
          <Dropdown
            inputId="mv-type"
            value={type}
            options={[
              { label: "Compra (entrada)", value: "purchase" },
              { label: "Ajuste manual", value: "adjustment" },
            ]}
            onChange={(e) => setType(e.value)}
            className="w-full"
          />
        </FormField>

        {type === "adjustment" && (
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-2">
              <RadioButton inputId="mv-in" checked={direction === "in"} onChange={() => setDirection("in")} />
              <label htmlFor="mv-in" className="text-sm">Entrada (+)</label>
            </span>
            <span className="flex items-center gap-2">
              <RadioButton inputId="mv-out" checked={direction === "out"} onChange={() => setDirection("out")} />
              <label htmlFor="mv-out" className="text-sm">Salida (−)</label>
            </span>
          </div>
        )}

        <div className="grid! grid-cols-2! gap-3">
          <FormField label="Cantidad *" htmlFor="mv-qty">
            <InputNumber
              inputId="mv-qty"
              value={qty}
              onValueChange={(e) => setQty(e.value ?? null)}
              min={0}
              maxFractionDigits={2}
              className="w-full"
            />
          </FormField>
          <FormField label="Expresada en" htmlFor="mv-mode">
            <Dropdown
              inputId="mv-mode"
              value={inContainers ? "container" : "base"}
              options={[
                ...(row.containerSize
                  ? [{ label: row.containerLabel || "envases", value: "container" }]
                  : []),
                { label: unitLabel, value: "base" },
              ]}
              onChange={(e) => setInContainers(e.value === "container")}
              className="w-full"
            />
          </FormField>
        </div>

        {qty != null && qty > 0 && (
          <p className="m-0 text-xs text-color-secondary">
            {delta > 0 ? "Entran" : "Salen"}{" "}
            <span className="font-bold">{Math.abs(delta).toLocaleString("es-CO")} {unitLabel}</span>
            {" → "}nuevo stock:{" "}
            <span className="font-bold">
              {(row.stockQty + delta).toLocaleString("es-CO")} {unitLabel}
            </span>
          </p>
        )}

        <FormField label="Nota (opcional)" htmlFor="mv-note">
          <InputText id="mv-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Factura #123, merma, etc." className="w-full" />
        </FormField>

        {error && <p className="m-0 text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2">
          <Button outlined label="Cancelar" onClick={onClose} disabled={pending} />
          <Button label="Registrar" icon="pi pi-check" onClick={save} loading={pending} disabled={!qty || pending} />
        </div>
      </div>
    </Dialog>
  );
}

/* ── Vincular a servicios ────────────────────────────────────────────────── */

function LinkServicesDialog({
  row,
  services,
  onClose,
}: {
  row: SupplyRow;
  services: { label: string; value: string }[];
  onClose: () => void;
}) {
  const [links, setLinks] = useState(row.links);
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [qty, setQty] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const unitLabel = row.unit === "unidad" ? "und" : row.unit;
  const available = services.filter((s) => !links.some((l) => l.serviceId === s.value));

  const add = () => {
    if (!serviceId || !qty) return;
    setError(null);
    startTransition(async () => {
      const result = await linkSupplyToService({
        serviceId,
        supplyId: row.id,
        qtyPerService: qty,
      });
      if (result && "error" in result) {
        setError(String(result.error));
        return;
      }
      const svc = services.find((s) => s.value === serviceId);
      setLinks((ls) => [
        ...ls,
        { serviceId, serviceName: svc?.label ?? "—", qtyPerService: qty },
      ]);
      setServiceId(null);
      setQty(null);
    });
  };

  const remove = (sId: string) => {
    startTransition(async () => {
      const result = await unlinkSupplyFromService(sId, row.id);
      if (result && "error" in result) {
        setError(String(result.error));
        return;
      }
      setLinks((ls) => ls.filter((l) => l.serviceId !== sId));
    });
  };

  return (
    <Dialog header={`Servicios que consumen — ${row.name}`} visible onHide={onClose} style={{ width: "560px", maxWidth: "95vw" }}>
      <div className="flex flex-column gap-3 pt-1">
        <p className="m-0 text-sm text-color-secondary">
          Define cuánto <span className="font-bold">{row.name}</span> se consume
          cada vez que se completa una cita con el servicio. Vincular es
          opcional: los servicios sin insumos no descuentan nada.
        </p>

        {links.length > 0 && (
          <div className="flex flex-column gap-1">
            {links.map((l) => (
              <div
                key={l.serviceId}
                className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {l.serviceName}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="whitespace-nowrap rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                    {l.qtyPerService.toLocaleString("es-CO")} {unitLabel} / cita
                  </span>
                  <button
                    type="button"
                    onClick={() => remove(l.serviceId)}
                    className="flex size-7 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                    aria-label="Quitar vínculo"
                  >
                    <i className="pi pi-times text-xs" />
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-xl border border-border/60 bg-primary/5 p-3">
          <p className="m-0 mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Agregar vínculo
          </p>
          <div className="flex flex-column gap-3">
            <FormField label="Servicio" htmlFor="ln-service">
              <Dropdown
                inputId="ln-service"
                value={serviceId}
                options={available}
                onChange={(e) => setServiceId(e.value)}
                placeholder={available.length ? "Seleccionar..." : "Todos los servicios ya están vinculados"}
                filter
                disabled={available.length === 0}
                className="w-full"
              />
            </FormField>
            <div className="flex items-end gap-2">
              <FormField
                label={`Consumo por cita (${unitLabel})`}
                htmlFor="ln-qty"
                className="min-w-0 flex-1 mb-0!"
              >
                <InputNumber
                  inputId="ln-qty"
                  value={qty}
                  onValueChange={(e) => setQty(e.value ?? null)}
                  min={0}
                  maxFractionDigits={2}
                  placeholder="10"
                  className="w-full"
                />
              </FormField>
              <Button
                type="button"
                icon="pi pi-plus"
                label="Vincular"
                onClick={add}
                loading={pending}
                disabled={!serviceId || !qty || pending}
                className="shrink-0"
              />
            </div>
          </div>
        </div>

        {error && <p className="m-0 text-sm text-red-600">{error}</p>}

        <div className="flex justify-end">
          <Button outlined label="Cerrar" onClick={onClose} />
        </div>
      </div>
    </Dialog>
  );
}
