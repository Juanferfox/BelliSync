"use client";

import { useState, useTransition } from "react";
import { MultiSelect, InputNumber, InputText, Dropdown, Button } from "@/lib/primereact";
import { addProductItem, addServiceSaleItem, addCustomSaleItem } from "./actions";

export type CatalogItem = {
  id: string;
  name: string;
  type: "product" | "service";
  priceLabel: string;
  priceCents: number;
  stockQty?: number; // solo para productos
};

type SelectionEntry = CatalogItem & { qty: number };

type GroupedOption = {
  label: string;
  items: { label: string; value: string; disabled?: boolean }[];
};

export function ItemSelector({
  orderId,
  catalog,
}: {
  orderId: string;
  catalog: CatalogItem[];
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [pending, startTransition] = useTransition();

  const catalogMap = new Map(catalog.map((i) => [i.id, i]));

  const groupedOptions: GroupedOption[] = [
    {
      label: "Productos",
      items: catalog
        .filter((i) => i.type === "product")
        .map((i) => ({
          label: i.stockQty !== undefined && i.stockQty <= 0
            ? `${i.name} — ${i.priceLabel} (sin stock)`
            : `${i.name} — ${i.priceLabel}`,
          value: i.id,
          disabled: i.stockQty !== undefined && i.stockQty <= 0,
        })),
    },
    {
      label: "Servicios",
      items: catalog
        .filter((i) => i.type === "service")
        .map((i) => ({
          label: `${i.name} — ${i.priceLabel}`,
          value: i.id,
        })),
    },
  ].filter((g) => g.items.length > 0);

  const selection: SelectionEntry[] = selectedIds
    .map((id) => {
      const item = catalogMap.get(id);
      return item ? { ...item, qty: quantities[id] ?? 1 } : null;
    })
    .filter((x): x is SelectionEntry => x !== null);

  const setQty = (id: string, val: number) =>
    setQuantities((prev) => ({ ...prev, [id]: val }));

  const deselect = (id: string) => {
    setSelectedIds((prev) => prev.filter((s) => s !== id));
    setQuantities((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  const handleAdd = () => {
    if (selection.length === 0 || pending) return;
    startTransition(async () => {
      const results: ({ success: true } | { error: string })[] = [];
      const failedIds: string[] = [];
      for (const item of selection) {
        const result = item.type === "product"
          ? await addProductItem(orderId, item.id, item.qty)
          : await addServiceSaleItem(orderId, item.id, item.qty);
        results.push(result);
        if ("error" in result) failedIds.push(item.id);
      }
      const errors = results
        .filter((r): r is { error: string } => "error" in r)
        .map((r) => r.error);
      if (errors.length > 0) {
        // eslint-disable-next-line no-alert
        alert(errors.join("\n"));
      }
      // Conserva los fallidos para reintentar sin duplicar los exitosos.
      setSelectedIds(failedIds);
      setQuantities((prev) => Object.fromEntries(
        failedIds.map((id) => [id, prev[id] ?? 1]),
      ));
    });
  };

  return (
    <div className="space-y-4">
      <MultiSelect
        value={selectedIds}
        options={groupedOptions}
        optionLabel="label"
        optionValue="value"
        optionGroupLabel="label"
        optionGroupChildren="items"
        onChange={(e: { value: string[] }) => setSelectedIds(e.value)}
        filter
        filterPlaceholder="Buscar..."
        placeholder="Buscar producto o servicio..."
        display="chip"
        className="w-full"
        emptyFilterMessage="Sin resultados"
        emptyMessage="No hay ítems disponibles"
      />

      {selection.length > 0 && (
        <div className="space-y-2">
          {selection.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-3 rounded-xl border border-border/60 bg-card px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="m-0 truncate text-sm font-bold text-900">{item.name}</p>
                <p className="m-0 text-xs text-color-secondary">
                  {item.priceLabel} c/u
                  {item.type === "product" && item.stockQty !== undefined && (
                    <span className="ml-2">· Stock: {item.stockQty}</span>
                  )}
                </p>
              </div>

              <InputNumber
                value={item.qty}
                onValueChange={(e) => setQty(item.id, e.value ?? 1)}
                min={1}
                max={item.type === "product" ? item.stockQty : undefined}
                showButtons
                buttonLayout="horizontal"
                decrementButtonClassName="p-button-outlined p-button-sm"
                incrementButtonClassName="p-button-outlined p-button-sm"
                incrementButtonIcon="pi pi-plus"
                decrementButtonIcon="pi pi-minus"
                inputClassName="w-14 text-center text-sm font-bold"
                disabled={pending}
              />

              <button
                type="button"
                onClick={() => deselect(item.id)}
                disabled={pending}
                className="text-color-secondary transition-colors hover:text-red-500 disabled:opacity-40"
                aria-label="Quitar"
              >
                <i className="pi pi-times text-sm" />
              </button>
            </div>
          ))}

          <Button
            label="Agregar a la orden"
            icon="pi pi-plus"
            onClick={handleAdd}
            loading={pending}
            disabled={pending}
            className="w-full mt-2 rounded-xl font-bold"
          />
        </div>
      )}

      <CustomSaleSection orderId={orderId} catalog={catalog} />
    </div>
  );
}

/**
 * Venta personalizada: precio manual, opcionalmente asociada a un servicio o
 * producto del catálogo. Ej: "limpieza facial" que normalmente vale 120.000 se
 * cobra en 90.000. El cliente se asigna en el panel de pago (no aquí).
 */
function CustomSaleSection({
  orderId,
  catalog,
}: {
  orderId: string;
  catalog: CatalogItem[];
}) {
  const [open, setOpen] = useState(false);
  const [linkId, setLinkId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const catalogMap = new Map(catalog.map((i) => [i.id, i]));

  const linkOptions: GroupedOption[] = [
    {
      label: "Servicios",
      items: catalog.filter((i) => i.type === "service").map((i) => ({ label: i.name, value: i.id })),
    },
    {
      label: "Productos",
      items: catalog.filter((i) => i.type === "product").map((i) => ({ label: i.name, value: i.id })),
    },
  ].filter((g) => g.items.length > 0);

  const onPickLink = (id: string | null) => {
    setLinkId(id);
    if (id) {
      const item = catalogMap.get(id);
      if (item) {
        if (!name.trim()) setName(item.name);
        if (price == null) setPrice(item.priceCents);
      }
    }
  };

  const reset = () => {
    setLinkId(null);
    setName("");
    setPrice(null);
    setQty(1);
    setError(null);
  };

  const handleAdd = () => {
    setError(null);
    const linked = linkId ? catalogMap.get(linkId) : null;
    const linkType = linked ? linked.type : "none";
    if (linkType === "none" && !name.trim()) {
      setError("Ingresa un concepto o asocia un servicio/producto.");
      return;
    }
    if (price == null || price < 0) {
      setError("Ingresa un precio válido.");
      return;
    }
    startTransition(async () => {
      const res = await addCustomSaleItem(orderId, {
        linkType,
        linkId: linkId ?? null,
        name: name.trim() || (linked?.name ?? ""),
        unitPriceCents: Math.round(price),
        qty,
      });
      if (res && "error" in res) {
        setError(res.error);
        return;
      }
      reset();
      setOpen(false);
    });
  };

  if (!open) {
    return (
      <Button
        type="button"
        label="Venta personalizada"
        icon="pi pi-pencil"
        outlined
        onClick={() => setOpen(true)}
        className="w-full rounded-xl font-bold"
      />
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4">
      <div className="flex items-center justify-between">
        <p className="m-0 text-sm font-bold text-900">Venta personalizada</p>
        <button
          type="button"
          onClick={() => { reset(); setOpen(false); }}
          className="text-color-secondary transition-colors hover:text-red-500"
          aria-label="Cerrar"
        >
          <i className="pi pi-times text-sm" />
        </button>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-color-secondary">Asociar servicio o producto (opcional)</label>
        <Dropdown
          value={linkId}
          options={linkOptions}
          optionLabel="label"
          optionValue="value"
          optionGroupLabel="label"
          optionGroupChildren="items"
          onChange={(e) => onPickLink(e.value)}
          filter
          showClear
          placeholder="Sin asociar..."
          className="w-full"
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-color-secondary">Concepto</label>
        <InputText
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={255}
          placeholder="Ej: Limpieza facial (precio especial)"
          className="w-full"
        />
      </div>

      <div className="flex gap-3">
        <div className="flex-1 space-y-1">
          <label className="text-xs font-medium text-color-secondary">Precio unitario</label>
          <InputNumber
            value={price}
            onValueChange={(e) => setPrice(e.value ?? null)}
            min={0}
            mode="currency"
            currency="COP"
            locale="es-CO"
            maxFractionDigits={0}
            placeholder="$ 0"
            className="w-full"
            inputClassName="w-full"
          />
        </div>
        <div className="w-28 space-y-1">
          <label className="text-xs font-medium text-color-secondary">Cantidad</label>
          <InputNumber
            value={qty}
            onValueChange={(e) => setQty(e.value ?? 1)}
            min={1}
            showButtons
            buttonLayout="horizontal"
            decrementButtonClassName="p-button-outlined p-button-sm"
            incrementButtonClassName="p-button-outlined p-button-sm"
            incrementButtonIcon="pi pi-plus"
            decrementButtonIcon="pi pi-minus"
            inputClassName="w-12 text-center text-sm font-bold"
          />
        </div>
      </div>

      {error && <p className="m-0 text-sm text-red-600">{error}</p>}

      <Button
        type="button"
        label="Agregar a la orden"
        icon="pi pi-plus"
        onClick={handleAdd}
        loading={pending}
        disabled={pending}
        className="w-full rounded-xl font-bold"
      />
    </div>
  );
}
