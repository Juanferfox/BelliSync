"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Dropdown, InputNumber, InputText } from "@/lib/primereact";
import { FormField, FormGrid } from "@/components/prime/form-layout";
import { createSupply } from "./actions";

export const UNIT_OPTIONS = [
  { label: "Mililitros (ml)", value: "ml" },
  { label: "Gramos (g)", value: "g" },
  { label: "Unidades", value: "unidad" },
];

/**
 * Alta de insumo. El stock inicial se captura en ENVASES si se definió un
 * envase (frasco de 50ml → "3 frascos" = 150ml) o en unidad base si no.
 * A la base de datos siempre viaja la unidad base.
 */
export function SupplyForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<string>("ml");
  const [containerLabel, setContainerLabel] = useState("");
  const [containerSize, setContainerSize] = useState<number | null>(null);
  const [initialQty, setInitialQty] = useState<number | null>(null);
  const [minStock, setMinStock] = useState<number | null>(null);
  const [costPesos, setCostPesos] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const hasContainer = !!containerSize && containerSize > 0;
  const unitLabel = unit === "unidad" ? "unidades" : unit;
  const stockBase = hasContainer
    ? (initialQty ?? 0) * (containerSize ?? 0)
    : (initialQty ?? 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);

    startTransition(async () => {
      const fd = new FormData();
      fd.set("name", name.trim());
      fd.set("unit", unit);
      if (containerLabel.trim()) fd.set("containerLabel", containerLabel.trim());
      if (hasContainer) fd.set("containerSize", String(containerSize));
      fd.set("stockQty", String(stockBase));
      fd.set("minStock", String(minStock ?? 0));
      // `cost_cents` guarda la unidad mínima de la moneda del tenant, igual que
      // `services.price_cents`: para COP eso es el peso entero. Multiplicar por
      // 100 aquí mostraba todos los costos de insumos 100× más grandes.
      if (costPesos != null) fd.set("costCents", String(Math.round(costPesos)));

      const result = await createSupply(fd);
      if (result && "error" in result) {
        setError(String(result.error));
        return;
      }
      setName("");
      setContainerLabel("");
      setContainerSize(null);
      setInitialQty(null);
      setMinStock(null);
      setCostPesos(null);
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      <FormGrid variant="form">
        <FormField label="Nombre *" htmlFor="sp-name">
          <InputText
            id="sp-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Aceite de almendras"
            className="w-full"
          />
        </FormField>

        <FormField label="Unidad de medida *" htmlFor="sp-unit">
          <Dropdown
            inputId="sp-unit"
            value={unit}
            options={UNIT_OPTIONS}
            onChange={(e) => setUnit(e.value)}
            className="w-full"
          />
        </FormField>

        <FormField
          label="Envase (opcional)"
          htmlFor="sp-container-label"
          helpText='Ej: "frasco", "tubo", "caja"'
        >
          <InputText
            id="sp-container-label"
            value={containerLabel}
            onChange={(e) => setContainerLabel(e.target.value)}
            placeholder="frasco"
            className="w-full"
          />
        </FormField>

        <FormField
          label={`Contenido del envase (${unitLabel})`}
          htmlFor="sp-container-size"
          helpText="Ej: frasco de 50 ml → 50"
        >
          <InputNumber
            inputId="sp-container-size"
            value={containerSize}
            onValueChange={(e) => setContainerSize(e.value ?? null)}
            min={0}
            maxFractionDigits={2}
            placeholder="50"
            className="w-full"
          />
        </FormField>

        <FormField
          label={hasContainer ? `Stock inicial (${containerLabel.trim() || "envases"})` : `Stock inicial (${unitLabel})`}
          htmlFor="sp-initial"
          helpText={
            hasContainer && initialQty
              ? `= ${stockBase.toLocaleString("es-CO")} ${unitLabel}`
              : undefined
          }
        >
          <InputNumber
            inputId="sp-initial"
            value={initialQty}
            onValueChange={(e) => setInitialQty(e.value ?? null)}
            min={0}
            maxFractionDigits={2}
            placeholder="0"
            className="w-full"
          />
        </FormField>

        <FormField
          label={`Stock mínimo (${unitLabel}) *`}
          htmlFor="sp-min"
          helpText="Al caer a este nivel se avisa por correo al dueño"
        >
          <InputNumber
            inputId="sp-min"
            value={minStock}
            onValueChange={(e) => setMinStock(e.value ?? null)}
            min={0}
            maxFractionDigits={2}
            placeholder="0"
            className="w-full"
          />
        </FormField>

        <FormField label="Costo por envase (COP)" htmlFor="sp-cost">
          <InputNumber
            inputId="sp-cost"
            value={costPesos}
            onValueChange={(e) => setCostPesos(e.value ?? null)}
            min={0}
            mode="currency"
            currency="COP"
            locale="es-CO"
            maxFractionDigits={0}
            placeholder="$ 0"
            className="w-full"
          />
        </FormField>
      </FormGrid>

      {error && <p className="m-0 mt-3 text-sm text-red-600">{error}</p>}

      <div className="mt-4 flex justify-end">
        <Button
          type="submit"
          icon="pi pi-plus"
          label="Agregar insumo"
          loading={pending}
          disabled={!name.trim() || pending}
        />
      </div>
    </form>
  );
}
