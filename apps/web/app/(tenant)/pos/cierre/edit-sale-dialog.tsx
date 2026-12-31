"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, Dropdown } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { PrimeCalendarControlled } from "@/components/prime/calendar-fields";
import { updateOrderSale } from "../actions";

export type SaleEditRow = {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  method: string;
};

const METHOD_OPTIONS = [
  { label: "Efectivo", value: "cash" },
  { label: "Transferencia", value: "transfer" },
  { label: "Tarjeta", value: "card" },
];

export function EditSaleDialog({
  row,
  open,
  onClose,
}: {
  row: SaleEditRow;
  open: boolean;
  onClose: () => void;
}) {
  const [date, setDate] = useState<string | null>(row.date);
  const [method, setMethod] = useState(row.method);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await updateOrderSale(
        row.id,
        date ?? "",
        method as "cash" | "transfer" | "card",
      );
      if (res && "error" in res) {
        setError(res.error);
        return;
      }
      onClose();
    });
  };

  return (
    <Dialog
      header="Editar venta"
      visible={open}
      onHide={onClose}
      style={{ width: "440px", maxWidth: "95vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      <form onSubmit={onSubmit} className="grid! gap-4">
        <p className="m-0 text-sm text-color-secondary">
          Corrige la fecha o el método de pago. Los ítems no se modifican aquí;
          para eso elimina la venta y vuelve a registrarla.
        </p>
        <FormField label="Fecha" htmlFor="es-date">
          <PrimeCalendarControlled value={date} onChange={setDate} className="w-full" />
        </FormField>
        <FormField label="Método de pago" htmlFor="es-method">
          <Dropdown
            inputId="es-method"
            value={method}
            options={METHOD_OPTIONS}
            onChange={(e) => setMethod(e.value as string)}
            className="w-full"
          />
        </FormField>

        {error && <p className="m-0 text-sm text-red-600">{error}</p>}

        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" outlined label="Cancelar" onClick={onClose} disabled={pending} />
          <Button type="submit" icon="pi pi-check" loading={pending} disabled={pending || !date} label="Guardar" />
        </div>
      </form>
    </Dialog>
  );
}
