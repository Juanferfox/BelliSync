"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, InputText } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { updateSupplier } from "./actions";

export type SupplierEditRow = {
  id: string;
  name: string;
  nit: string | null;
  email: string | null;
  phone: string | null;
  termsDays: number;
};

export function EditSupplierDialog({
  row,
  open,
  onClose,
}: {
  row: SupplierEditRow;
  open: boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState(row.name);
  const [nit, setNit] = useState(row.nit ?? "");
  const [email, setEmail] = useState(row.email ?? "");
  const [phone, setPhone] = useState(row.phone ?? "");
  const [termsDays, setTermsDays] = useState(String(row.termsDays));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.set("name", name);
    fd.set("nit", nit);
    fd.set("email", email);
    fd.set("phone", phone);
    fd.set("termsDays", termsDays);

    startTransition(async () => {
      const res = await updateSupplier(row.id, fd);
      if (res && "error" in res) {
        setError(res.error);
        return;
      }
      onClose();
    });
  };

  return (
    <Dialog
      header="Editar proveedor"
      visible={open}
      onHide={onClose}
      style={{ width: "500px", maxWidth: "95vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      <form onSubmit={onSubmit} className="grid! gap-4">
        <FormField label="Nombre" htmlFor="edit-sup-name">
          <InputText
            id="edit-sup-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full"
          />
        </FormField>

        <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2!">
          <FormField label="NIT" htmlFor="edit-sup-nit">
            <InputText
              id="edit-sup-nit"
              value={nit}
              onChange={(e) => setNit(e.target.value)}
              className="w-full"
            />
          </FormField>
          <FormField label="Teléfono" htmlFor="edit-sup-phone">
            <InputText
              id="edit-sup-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full"
            />
          </FormField>
        </div>

        <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2!">
          <FormField label="Email" htmlFor="edit-sup-email">
            <InputText
              id="edit-sup-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full"
            />
          </FormField>
          <FormField label="Plazo de pago (días)" htmlFor="edit-sup-terms">
            <InputText
              id="edit-sup-terms"
              type="number"
              value={termsDays}
              onChange={(e) => setTermsDays(e.target.value)}
              className="w-full"
            />
          </FormField>
        </div>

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
