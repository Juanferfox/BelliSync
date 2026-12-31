"use client";

import { useMemo, useState, useTransition } from "react";
import { Button, Dialog, Dropdown, InputNumber, InputText, InputTextarea } from "@/lib/primereact";
import { PrimeCalendarControlled } from "@/components/prime/calendar-fields";
import { FormField } from "@/components/prime/form-layout";
import { deleteProduct, registerProductMovement, updateProduct } from "./actions";

interface Product {
  id: string;
  name: string;
  sku: string | null;
  description: string | null;
  priceCents: number;
  costCents: number;
  stockQty: number;
  lowStockThreshold: number;
  active: boolean;
}

interface Labels {
  delete: string;
  edit: string;
  save: string;
  cancel: string;
  confirmTitle: string;
  confirmBody: string;
  confirmYes: string;
  confirmNo: string;
  fieldName: string;
  fieldSku: string;
  fieldPrice: string;
  fieldCost: string;
  fieldLowStock: string;
}

interface Props {
  product: Product;
  labels: Labels;
}

const MOVEMENT_TYPES = [
  { label: "Ingreso / compra", value: "purchase" },
  { label: "Ajuste de inventario", value: "adjustment" },
];

export function ProductRowActions({ product, labels }: Props) {
  const [pending, startTransition] = useTransition();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showMovementModal, setShowMovementModal] = useState(false);
  const [movementType, setMovementType] = useState<"purchase" | "adjustment">("purchase");
  const [quantity, setQuantity] = useState<number | null>(null);
  const [direction, setDirection] = useState<"in" | "out">("in");
  const [occurredAt, setOccurredAt] = useState("");
  const [note, setNote] = useState("");
  const [movementError, setMovementError] = useState<string | null>(null);

  const delta = useMemo(() => {
    const units = Math.abs(Math.trunc(quantity ?? 0));
    return direction === "out" ? -units : units;
  }, [direction, quantity]);
  const projectedStock = product.stockQty + delta;
  const isOutgoing = movementType === "adjustment" && direction === "out";

  function resetMovement() {
    setMovementType("purchase");
    setQuantity(null);
    setDirection("in");
    setOccurredAt("");
    setNote("");
    setMovementError(null);
  }

  function closeMovement() {
    setShowMovementModal(false);
    resetMovement();
  }

  function handleMovementSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!delta) {
      setMovementError("Indica una cantidad mayor que cero.");
      return;
    }
    if (projectedStock < 0) {
      setMovementError("El movimiento dejaría el inventario en negativo.");
      return;
    }

    setMovementError(null);
    startTransition(async () => {
      const result = await registerProductMovement({
        productId: product.id,
        type: movementType,
        delta,
        note: note.trim() || null,
        occurredAt: occurredAt || null,
      });
      if ("error" in result) {
        setMovementError(result.error);
        return;
      }
      closeMovement();
    });
  }

  function handleDelete() {
    setShowDeleteModal(false);
    startTransition(async () => {
      await deleteProduct(product.id);
    });
  }

  function handleEditSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setShowEditModal(false);
    startTransition(async () => {
      await updateProduct(product.id, formData);
    });
  }

  return (
    <div className="py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          icon="pi pi-plus-minus"
          label="Movimiento"
          outlined
          size="small"
          disabled={pending}
          onClick={() => setShowMovementModal(true)}
          className="rounded-xl font-semibold"
        />
        <Button
          outlined
          size="small"
          disabled={pending}
          onClick={() => setShowEditModal(true)}
          className="rounded-xl font-semibold"
        >
          {labels.edit}
        </Button>
        <Button
          text
          severity="danger"
          size="small"
          disabled={pending}
          onClick={() => setShowDeleteModal(true)}
          className="rounded-xl font-semibold"
        >
          {labels.delete}
        </Button>
      </div>

      <Dialog
        visible={showMovementModal}
        onHide={closeMovement}
        header={`Movimiento de inventario — ${product.name}`}
        modal
        draggable={false}
        resizable={false}
        dismissableMask={!pending}
        className="w-[92vw] max-w-[620px]"
        contentClassName="p-0"
      >
        <div className="p-4 md:p-5">
          <p className="m-0 mb-4 text-sm leading-6 text-color-secondary">
            Cada movimiento queda registrado en el kardex con fecha, responsable y observación. El stock no se edita directamente.
          </p>
          <form onSubmit={handleMovementSubmit} className="space-y-4">
            <div className="grid! grid-cols-1! gap-3 md:grid-cols-2!">
              <FormField label="Tipo de movimiento">
                <Dropdown
                  value={movementType}
                  options={MOVEMENT_TYPES}
                  optionLabel="label"
                  optionValue="value"
                  onChange={(event) => {
                    const type = event.value as "purchase" | "adjustment";
                    setMovementType(type);
                    if (type === "purchase") setDirection("in");
                  }}
                  disabled={pending}
                  className="w-full"
                />
              </FormField>

              <FormField label="Fecha del movimiento">
                <PrimeCalendarControlled
                  value={occurredAt || null}
                  onChange={setOccurredAt}
                  className="w-full"
                />
              </FormField>

              {movementType === "adjustment" ? (
                <FormField label="Efecto en inventario">
                  <Dropdown
                    value={direction}
                    options={[
                      { label: "Aumentar stock", value: "in" },
                      { label: "Disminuir stock", value: "out" },
                    ]}
                    optionLabel="label"
                    optionValue="value"
                    onChange={(event) => setDirection(event.value as "in" | "out")}
                    disabled={pending}
                    className="w-full"
                  />
                </FormField>
              ) : null}

              <FormField label="Cantidad" className={movementType === "adjustment" ? "" : "md:col-span-2"}>
                <InputNumber
                  value={quantity}
                  onValueChange={(event) => setQuantity(event.value ?? null)}
                  min={1}
                  useGrouping={false}
                  disabled={pending}
                  inputClassName="w-full"
                  className="w-full"
                />
              </FormField>

              <FormField label="Observación" className="md:col-span-2">
                <InputTextarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={3}
                  maxLength={500}
                  disabled={pending}
                  placeholder="Ej.: compra a proveedor, conteo físico, daño o vencimiento"
                  className="w-full"
                />
              </FormField>
            </div>

            <div className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm">
              Stock actual: <strong>{product.stockQty}</strong> · movimiento: <strong>{delta > 0 ? `+${delta}` : delta}</strong> · stock resultante: <strong>{projectedStock}</strong>
            </div>
            {movementError ? <p className="m-0 text-sm text-red-600">{movementError}</p> : null}

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <Button type="button" outlined size="small" disabled={pending} onClick={closeMovement} className="w-full rounded-xl font-semibold sm:w-auto">
                {labels.cancel}
              </Button>
              <Button type="submit" size="small" loading={pending} disabled={pending || !delta || projectedStock < 0} className="w-full rounded-xl font-bold sm:w-auto">
                Guardar movimiento
              </Button>
            </div>
          </form>
        </div>
      </Dialog>

      <Dialog
        visible={showEditModal}
        onHide={() => setShowEditModal(false)}
        header={`${labels.edit} — ${product.name}`}
        modal
        draggable={false}
        resizable={false}
        dismissableMask
        className="w-[92vw] max-w-[620px]"
        contentClassName="p-0"
      >
        <div className="p-4 md:p-5">
          <p className="m-0 mb-4 text-sm leading-6 text-color-secondary">
            Actualiza los datos comerciales. Para cambiar existencias usa “Movimiento”, así se conserva la trazabilidad.
          </p>
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <input type="hidden" name="active" value={String(product.active)} />
            <div className="grid! grid-cols-1! gap-3 md:grid-cols-2!">
              <FormField label={labels.fieldName}>
                <InputText name="name" required defaultValue={product.name} className="w-full" />
              </FormField>
              <FormField label={labels.fieldSku}>
                <InputText name="sku" defaultValue={product.sku ?? ""} className="w-full" />
              </FormField>
              <FormField label={`${labels.fieldPrice} (COP)`}>
                <InputNumber name="priceCents" required min={0} defaultValue={product.priceCents} useGrouping={false} className="w-full" inputClassName="w-full" />
              </FormField>
              <FormField label={`${labels.fieldCost} (COP)`}>
                <InputNumber name="costCents" min={0} defaultValue={product.costCents} useGrouping={false} className="w-full" inputClassName="w-full" />
              </FormField>
              <FormField label={labels.fieldLowStock}>
                <InputNumber name="lowStockThreshold" min={0} defaultValue={product.lowStockThreshold} useGrouping={false} className="w-full" inputClassName="w-full" />
              </FormField>
              <FormField label="Descripción" className="md:col-span-2">
                <InputTextarea name="description" defaultValue={product.description ?? ""} rows={3} maxLength={2000} className="w-full" />
              </FormField>
            </div>
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <Button type="button" outlined size="small" onClick={() => setShowEditModal(false)} className="w-full rounded-xl font-semibold sm:w-auto">
                {labels.cancel}
              </Button>
              <Button type="submit" size="small" loading={pending} disabled={pending} className="w-full rounded-xl font-bold sm:w-auto">
                {labels.save}
              </Button>
            </div>
          </form>
        </div>
      </Dialog>

      <Dialog
        visible={showDeleteModal}
        onHide={() => setShowDeleteModal(false)}
        header={labels.confirmTitle}
        modal
        draggable={false}
        resizable={false}
        dismissableMask
        className="w-[92vw] max-w-[420px]"
        contentClassName="p-0"
      >
        <div className="p-4 md:p-5">
          <p className="m-0 mb-6 text-sm leading-6 text-color-secondary">
            {labels.confirmBody} <strong>{product.name}</strong>?
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button outlined size="small" onClick={() => setShowDeleteModal(false)} className="w-full rounded-xl font-semibold sm:w-auto">
              {labels.confirmNo}
            </Button>
            <Button severity="danger" size="small" onClick={handleDelete} loading={pending} disabled={pending} className="w-full rounded-xl font-bold sm:w-auto">
              {labels.confirmYes}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
