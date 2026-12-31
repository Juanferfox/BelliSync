"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, InputText, InputSwitch, Dropdown } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { updateResource } from "./actions";

export type ResourceEditRow = {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
};

const TYPE_OPTIONS = [
  { label: "Sala", value: "room" },
  { label: "Equipo", value: "equipment" },
  { label: "Otro", value: "other" },
];

export function EditResourceDialog({
  row,
  open,
  onClose,
  labels,
}: {
  row: ResourceEditRow;
  open: boolean;
  onClose: () => void;
  labels: {
    title: string;
    name: string;
    type: string;
    active: string;
    save: string;
    cancel: string;
  };
}) {
  const [name, setName] = useState(row.name);
  const [type, setType] = useState(row.type || "room");
  const [isActive, setIsActive] = useState(row.isActive);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.set("name", name);
    fd.set("type", type);
    fd.set("isActive", isActive ? "true" : "false");

    startTransition(async () => {
      const res = await updateResource(row.id, fd);
      if (res && "error" in res) {
        setError(typeof res.error === "string" ? res.error : "Error al guardar");
        return;
      }
      onClose();
    });
  };

  return (
    <Dialog
      header={labels.title}
      visible={open}
      onHide={onClose}
      style={{ width: "480px", maxWidth: "95vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      <form onSubmit={onSubmit} className="grid! gap-4">
        <FormField label={labels.name} htmlFor="edit-res-name">
          <InputText
            id="edit-res-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full"
          />
        </FormField>

        <FormField label={labels.type} htmlFor="edit-res-type">
          <Dropdown
            inputId="edit-res-type"
            value={type}
            options={TYPE_OPTIONS}
            onChange={(e) => setType(e.value)}
            className="w-full"
          />
        </FormField>

        <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2">
          <span className="text-sm font-medium">{labels.active}</span>
          <InputSwitch checked={isActive} onChange={(e) => setIsActive(e.value)} />
        </label>

        {error && <p className="m-0 text-sm text-red-600">{error}</p>}

        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" outlined label={labels.cancel} onClick={onClose} disabled={pending} />
          <Button
            type="submit"
            icon="pi pi-check"
            loading={pending}
            disabled={pending || !name}
            label={labels.save}
          />
        </div>
      </form>
    </Dialog>
  );
}
