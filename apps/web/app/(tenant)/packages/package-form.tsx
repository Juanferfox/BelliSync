"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Checkbox,
  Dropdown,
  InputNumber,
  InputText,
  InputTextarea,
} from "@/lib/primereact";
import {
  FormField,
  FormGrid,
  SectionCard,
} from "@/components/prime/form-layout";
import { PrimeCalendarField } from "@/components/prime/calendar-fields";
import { createPackage, updatePackage } from "./actions";

type ServiceOption = { id: string; name: string };
type ProductOption = { id: string; name: string };

export type PackageFormItem = {
  type: "service" | "product";
  serviceId?: string;
  productId?: string;
  sessions: number;
};

export type PackageFormValues = {
  id?: string;
  name?: string;
  description?: string;
  priceCents?: number;
  originalPriceCents?: number;
  isPromotion?: boolean;
  promoLabel?: string;
  promoStart?: string;
  promoEnd?: string;
  isActive?: boolean;
  items?: PackageFormItem[];
};

export function PackageForm({
  services,
  products,
  defaultValues = {},
}: {
  services: ServiceOption[];
  products: ProductOption[];
  defaultValues?: PackageFormValues;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState(defaultValues.name ?? "");
  const [description, setDescription] = useState(defaultValues.description ?? "");
  const [priceCents, setPriceCents] = useState<number>(defaultValues.priceCents ?? 0);
  const [originalPriceCents, setOriginalPriceCents] = useState<number | null>(
    defaultValues.originalPriceCents ?? null
  );
  const [isPromotion, setIsPromotion] = useState(defaultValues.isPromotion ?? false);
  const [promoLabel, setPromoLabel] = useState(defaultValues.promoLabel ?? "");
  const [isActive, setIsActive] = useState(defaultValues.isActive ?? true);

  // Items
  const [items, setItems] = useState<PackageFormItem[]>(
    defaultValues.items ?? []
  );

  function addItem() {
    setItems((prev) => [
      ...prev,
      { type: "service", serviceId: undefined, productId: undefined, sessions: 1 },
    ]);
  }

  function removeItem(idx: number) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateItem(idx: number, patch: Partial<PackageFormItem>) {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const updated = { ...it, ...patch };
        // Switching type → clear the other id
        if (patch.type === "service") updated.productId = undefined;
        if (patch.type === "product") updated.serviceId = undefined;
        return updated;
      })
    );
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (items.length === 0) {
      setError("Agrega al menos un ítem al paquete.");
      return;
    }

    const itemsPayload = items.map((it) => ({
      serviceId: it.type === "service" ? (it.serviceId ?? null) : null,
      productId: it.type === "product" ? (it.productId ?? null) : null,
      sessions: it.sessions,
    }));

    const fd = new FormData(e.currentTarget);
    fd.set("priceCents", String(priceCents));
    fd.set("originalPriceCents", originalPriceCents !== null ? String(originalPriceCents) : "");
    fd.set("isPromotion", String(isPromotion));
    fd.set("isActive", String(isActive));
    fd.set("items", JSON.stringify(itemsPayload));

    startTransition(async () => {
      const result = defaultValues.id
        ? await updatePackage(defaultValues.id, fd)
        : await createPackage(fd);

      if (result && "error" in result) {
        setError(typeof result.error === "string" ? result.error : "Error al guardar");
        return;
      }
      router.push("/packages");
    });
  }

  const typeOptions = [
    { label: "Servicio", value: "service" },
    { label: "Producto", value: "product" },
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <SectionCard title="Información del paquete">
        <FormGrid variant="form">
          <FormField label="Nombre del paquete" htmlFor="pkg-name">
            <InputText
              id="pkg-name"
              name="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
                           className="w-full"
            />
          </FormField>

          <FormField label="Precio total (COP)" htmlFor="pkg-price">
            <InputNumber
              id="pkg-price"
              value={priceCents}
              onValueChange={(e) => setPriceCents(e.value ?? 0)}
              mode="currency"
              currency="COP"
              locale="es-CO"
              minFractionDigits={0}
              className="w-full"
            />
          </FormField>

          <FormField label="Precio original (tachado, opcional)" htmlFor="pkg-orig">
            <InputNumber
              id="pkg-orig"
              value={originalPriceCents}
              onValueChange={(e) => setOriginalPriceCents(e.value ?? null)}
              mode="currency"
              currency="COP"
              locale="es-CO"
              minFractionDigits={0}
              className="w-full"
            />
          </FormField>

          <FormField label="Descripción" htmlFor="pkg-desc">
            <InputTextarea
              id="pkg-desc"
              name="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full"
            />
          </FormField>
        </FormGrid>

        <div className="mt-4 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Checkbox
              inputId="pkg-active"
              checked={isActive}
              onChange={(e) => setIsActive(e.checked ?? true)}
            />
            <label htmlFor="pkg-active" className="text-sm cursor-pointer">
              Paquete activo
            </label>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              inputId="pkg-promo"
              checked={isPromotion}
              onChange={(e) => setIsPromotion(e.checked ?? false)}
            />
            <label htmlFor="pkg-promo" className="text-sm cursor-pointer">
              Es promoción
            </label>
          </div>
        </div>

        {isPromotion && (
          <FormGrid variant="form" className="mt-4">
            <FormField label="Etiqueta de promoción" htmlFor="pkg-promo-label">
              <InputText
                id="pkg-promo-label"
                name="promoLabel"
                value={promoLabel}
                onChange={(e) => setPromoLabel(e.target.value)}
                placeholder="Ej: PromoMadres"
                className="w-full"
              />
            </FormField>

            <FormField label="Vigencia desde" htmlFor="pkg-promo-start">
              <PrimeCalendarField
                name="promoStart"
                defaultValue={defaultValues.promoStart ?? null}
                className="w-full"
              />
            </FormField>

            <FormField label="Vigencia hasta" htmlFor="pkg-promo-end">
              <PrimeCalendarField
                name="promoEnd"
                defaultValue={defaultValues.promoEnd ?? null}
                className="w-full"
              />
            </FormField>
          </FormGrid>
        )}
      </SectionCard>

      <SectionCard
        title="Ítems del paquete"
        headerRight={
          <Button
            type="button"
            label="Agregar ítem"
            icon="pi pi-plus"
            size="small"
            outlined
            onClick={addItem}
          />
        }
      >
        {items.length === 0 && (
          <p className="text-sm text-muted-foreground py-2">
            Agrega servicios o productos al paquete.
          </p>
        )}

        <div className="space-y-3">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="flex flex-wrap gap-3 items-end rounded-lg border border-border p-3 bg-muted/20"
            >
              {/* Tipo */}
              <FormField label="Tipo" className="min-w-[110px]">
                <Dropdown
                  value={item.type}
                  options={typeOptions}
                  onChange={(e) => updateItem(idx, { type: e.value })}
                  className="w-full"
                />
              </FormField>

              {/* Servicio o Producto */}
              {item.type === "service" ? (
                <FormField label="Servicio" className="min-w-[180px] flex-1">
                  <Dropdown
                    value={item.serviceId ?? null}
                    options={services.map((s) => ({ label: s.name, value: s.id }))}
                    onChange={(e) => updateItem(idx, { serviceId: e.value })}
                    placeholder="Selecciona un servicio"
                    filter
                    className="w-full"
                  />
                </FormField>
              ) : (
                <FormField label="Producto" className="min-w-[180px] flex-1">
                  <Dropdown
                    value={item.productId ?? null}
                    options={products.map((p) => ({ label: p.name, value: p.id }))}
                    onChange={(e) => updateItem(idx, { productId: e.value })}
                    placeholder="Selecciona un producto"
                    filter
                    className="w-full"
                  />
                </FormField>
              )}

              {/* Sesiones */}
              <FormField label={item.type === "service" ? "Sesiones" : "Cantidad"} className="w-[90px]">
                <InputNumber
                  value={item.sessions}
                  onValueChange={(e) => updateItem(idx, { sessions: e.value ?? 1 })}
                  min={1}
                  max={500}
                  showButtons
                  className="w-full"
                />
              </FormField>

              <Button
                type="button"
                icon="pi pi-trash"
                severity="danger"
                text
                rounded
                onClick={() => removeItem(idx)}
                className="mb-1"
              />
            </div>
          ))}
        </div>
      </SectionCard>

      {error && (
        <p className="text-sm text-destructive">{error}</p>
      )}

      <div className="flex gap-2 justify-end">
        <Button
          type="button"
          label="Cancelar"
          severity="secondary"
          outlined
          onClick={() => router.push("/packages")}
          disabled={pending}
        />
        <Button
          type="submit"
          label={defaultValues.id ? "Guardar cambios" : "Crear paquete"}
          icon="pi pi-check"
          loading={pending}
        />
      </div>
    </form>
  );
}
