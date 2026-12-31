"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, Dropdown, InputNumber } from "@/lib/primereact";
import { PrimeCalendarField } from "@/components/prime/calendar-fields";
import { FormField } from "@/components/prime/form-layout";
import { assignPackageToClient } from "@/app/(tenant)/packages/actions";

type PackageOption = {
  id: string;
  name: string;
  priceCents: number;
};

export function AssignPackageDialog({
  clientId,
  packages,
}: {
  clientId: string;
  packages: PackageOption[];
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(null);
  const [paidCents, setPaidCents] = useState<number>(0);

  const selectedPkg = packages.find((p) => p.id === selectedPackageId);

  function handlePackageSelect(id: string) {
    setSelectedPackageId(id);
    const pkg = packages.find((p) => p.id === id);
    if (pkg) setPaidCents(pkg.priceCents);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedPackageId) {
      setError("Selecciona un paquete");
      return;
    }
    setError(null);

    const fd = new FormData(e.currentTarget);
    fd.set("clientId", clientId);
    fd.set("packageId", selectedPackageId);
    fd.set("paidCents", String(paidCents));

    startTransition(async () => {
      const result = await assignPackageToClient(fd);
      if (result && "error" in result) {
        setError(typeof result.error === "string" ? result.error : "Error al asignar");
        return;
      }
      setOpen(false);
      setSelectedPackageId(null);
      setPaidCents(0);
    });
  }

  if (packages.length === 0) return null;

  return (
    <>
      <Button
        label="Asignar paquete"
        icon="pi pi-box"
        size="small"
        outlined
        onClick={() => setOpen(true)}
      />

      <Dialog
        visible={open}
        onHide={() => setOpen(false)}
        header="Asignar paquete al cliente"
        style={{ width: "440px", maxWidth: "95vw" }}
        modal
        draggable={false}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-1">
          <FormField label="Paquete" htmlFor="assign-pkg">
            <Dropdown
              inputId="assign-pkg"
              value={selectedPackageId}
              options={packages.map((p) => ({ label: p.name, value: p.id }))}
              onChange={(e) => handlePackageSelect(e.value)}
              placeholder="Selecciona un paquete"
              filter
              className="w-full"
            />
          </FormField>

          <FormField
            label="Monto cobrado (COP)"
            htmlFor="assign-paid"
            helpText={
              selectedPkg
                ? `Precio de lista: $${selectedPkg.priceCents.toLocaleString("es-CO")}`
                : "Puedes cobrar un valor distinto al de lista."
            }
          >
            <InputNumber
              inputId="assign-paid"
              value={paidCents}
              onValueChange={(e) => setPaidCents(e.value ?? 0)}
              mode="currency"
              currency="COP"
              locale="es-CO"
              minFractionDigits={0}
              className="w-full"
              inputClassName="w-full"
            />
          </FormField>

          <FormField
            label="Fecha de compra"
            helpText="Déjala vacía para usar hoy. Sirve para registrar paquetes vendidos antes."
          >
            <PrimeCalendarField name="purchasedAt" defaultValue={null} className="w-full" />
          </FormField>

          <FormField label="Vence el (opcional)" helpText="Déjalo vacío si el paquete no caduca.">
            <PrimeCalendarField name="expiresAt" defaultValue={null} className="w-full" />
          </FormField>

          {error && <p className="m-0 text-sm text-red-600">{error}</p>}

          <div className="mt-2 flex justify-end gap-2 border-t border-border pt-3">
            <Button
              type="button"
              label="Cancelar"
              severity="secondary"
              outlined
              onClick={() => setOpen(false)}
              disabled={pending}
            />
            <Button
              type="submit"
              label="Asignar"
              icon="pi pi-check"
              loading={pending}
              disabled={!selectedPackageId}
            />
          </div>
        </form>
      </Dialog>
    </>
  );
}
