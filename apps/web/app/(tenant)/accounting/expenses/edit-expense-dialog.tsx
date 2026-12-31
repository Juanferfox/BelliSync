"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, InputText, InputTextarea, Dropdown } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { PrimeCalendarControlled } from "@/components/prime/calendar-fields";
import { updateExpense } from "./actions";

export type ExpenseEditRow = {
  id: string;
  categoryId: string;
  supplierId: string | null;
  amountCents: number;
  taxCents: number;
  paymentMethod: string;
  /** YYYY-MM-DD */
  date: string;
  description: string | null;
};

const METHOD_OPTIONS = [
  { label: "Efectivo", value: "cash" },
  { label: "Transferencia", value: "transfer" },
  { label: "Tarjeta", value: "card" },
  { label: "Otro", value: "other" },
];

export function EditExpenseDialog({
  row,
  open,
  onClose,
  categories,
  suppliers,
}: {
  row: ExpenseEditRow;
  open: boolean;
  onClose: () => void;
  categories: { label: string; value: string }[];
  suppliers: { label: string; value: string }[];
}) {
  const [categoryId, setCategoryId] = useState(row.categoryId);
  const [supplierId, setSupplierId] = useState(row.supplierId ?? "");
  const [amount, setAmount] = useState(String(row.amountCents));
  const [tax, setTax] = useState(String(row.taxCents));
  const [method, setMethod] = useState(row.paymentMethod);
  const [date, setDate] = useState<string | null>(row.date);
  const [description, setDescription] = useState(row.description ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.set("categoryId", categoryId);
    fd.set("supplierId", supplierId);
    fd.set("amountCents", amount);
    fd.set("taxCents", tax || "0");
    fd.set("paymentMethod", method);
    fd.set("date", date ?? "");
    fd.set("description", description);

    startTransition(async () => {
      const res = await updateExpense(row.id, fd);
      if (res && "error" in res) {
        setError(res.error);
        return;
      }
      onClose();
    });
  };

  return (
    <Dialog
      header="Editar gasto"
      visible={open}
      onHide={onClose}
      style={{ width: "560px", maxWidth: "95vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      <form onSubmit={onSubmit} className="grid! gap-4">
        <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2!">
          <FormField label="Categoría" htmlFor="ee-cat">
            <Dropdown
              inputId="ee-cat"
              value={categoryId}
              options={categories}
              onChange={(e) => setCategoryId(e.value as string)}
              className="w-full"
              filter
              required
            />
          </FormField>
          <FormField label="Proveedor" htmlFor="ee-sup">
            <Dropdown
              inputId="ee-sup"
              value={supplierId}
              options={[{ label: "— ninguno —", value: "" }, ...suppliers]}
              onChange={(e) => setSupplierId((e.value as string) ?? "")}
              className="w-full"
              filter
            />
          </FormField>
        </div>

        <div className="grid! grid-cols-1! gap-3 sm:grid-cols-3!">
          <FormField label="Monto (¢)" htmlFor="ee-amount">
            <InputText
              id="ee-amount"
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              className="w-full"
            />
          </FormField>
          <FormField label="IVA (¢)" htmlFor="ee-tax">
            <InputText
              id="ee-tax"
              type="number"
              value={tax}
              onChange={(e) => setTax(e.target.value)}
              className="w-full"
            />
          </FormField>
          <FormField label="Método" htmlFor="ee-method">
            <Dropdown
              inputId="ee-method"
              value={method}
              options={METHOD_OPTIONS}
              onChange={(e) => setMethod(e.value as string)}
              className="w-full"
            />
          </FormField>
        </div>

        <FormField label="Fecha" htmlFor="ee-date">
          <PrimeCalendarControlled value={date} onChange={setDate} className="w-full" />
        </FormField>

        <FormField label="Descripción" htmlFor="ee-desc">
          <InputTextarea
            id="ee-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            className="w-full"
          />
        </FormField>

        {error && <p className="m-0 text-sm text-red-600">{error}</p>}

        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" outlined label="Cancelar" onClick={onClose} disabled={pending} />
          <Button
            type="submit"
            icon="pi pi-check"
            loading={pending}
            disabled={pending || !categoryId || !amount}
            label="Guardar cambios"
          />
        </div>
      </form>
    </Dialog>
  );
}
