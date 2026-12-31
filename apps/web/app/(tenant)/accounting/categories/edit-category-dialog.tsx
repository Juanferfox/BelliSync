"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, InputText } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { updateCategory } from "./actions";

export type CategoryEditRow = {
  id: string;
  name: string;
  deductible: boolean;
};

export function EditCategoryDialog({
  row,
  open,
  onClose,
}: {
  row: CategoryEditRow;
  open: boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState(row.name);
  const [deductible, setDeductible] = useState(row.deductible);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.set("name", name);
    fd.set("deductible", deductible ? "true" : "false");

    startTransition(async () => {
      const res = await updateCategory(row.id, fd);
      if (res && "error" in res) {
        setError(res.error);
        return;
      }
      onClose();
    });
  };

  return (
    <Dialog
      header="Editar categoría"
      visible={open}
      onHide={onClose}
      style={{ width: "440px", maxWidth: "95vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      <form onSubmit={onSubmit} className="grid! gap-4">
        <FormField label="Nombre" htmlFor="edit-cat-name">
          <InputText
            id="edit-cat-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full"
          />
        </FormField>

        <label className="flex h-[51px] m-0 items-center gap-3 rounded border border-border/70 px-4 text-sm font-medium">
          <input
            type="checkbox"
            checked={deductible}
            onChange={(e) => setDeductible(e.target.checked)}
            className="size-4 rounded border-border"
          />
          <span>Deducible</span>
        </label>

        {error && <p className="m-0 text-sm text-red-600">{error}</p>}

        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" outlined label="Cancelar" onClick={onClose} disabled={pending} />
          <Button
            type="submit"
            icon="pi pi-check"
            loading={pending}
            disabled={pending || !name}
            label="Guardar cambios"
          />
        </div>
      </form>
    </Dialog>
  );
}
