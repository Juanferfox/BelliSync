"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, Dropdown, InputNumber } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { PrimeCalendarField } from "@/components/prime/calendar-fields";
import { assignServiceToClient } from "@/app/(tenant)/packages/actions";

type ServiceOption = {
  id: string;
  name: string;
  sessions: number;   // default sessions from the service
  priceCents: number;
};

export function AssignServiceSessionsDialog({
  clientId,
  services,
}: {
  clientId: string;
  services: ServiceOption[];
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [totalSessions, setTotalSessions] = useState<number>(1);
  const [paidCents, setPaidCents] = useState<number>(0);

  // When service changes, pre-fill sessions and price from its defaults
  function handleServiceSelect(id: string) {
    setSelectedServiceId(id);
    const svc = services.find((s) => s.id === id);
    if (svc) {
      setTotalSessions(svc.sessions);
      setPaidCents(svc.priceCents * svc.sessions);
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedServiceId) { setError("Selecciona un servicio"); return; }
    setError(null);

    const fd = new FormData(e.currentTarget);
    fd.set("clientId", clientId);
    fd.set("serviceId", selectedServiceId);
    fd.set("totalSessions", String(totalSessions));
    fd.set("paidCents", String(paidCents));

    startTransition(async () => {
      const result = await assignServiceToClient(fd);
      if (result && "error" in result) {
        setError(typeof result.error === "string" ? result.error : "Error al asignar");
        return;
      }
      setOpen(false);
      setSelectedServiceId(null);
      setTotalSessions(1);
      setPaidCents(0);
    });
  }

  if (services.filter((s) => s.sessions >= 1).length === 0) return null;

  return (
    <>
      <Button
        label="Asignar sesiones"
        icon="pi pi-calendar-plus"
        size="small"
        outlined
        onClick={() => setOpen(true)}
      />

      <Dialog
        visible={open}
        onHide={() => setOpen(false)}
        header="Asignar sesiones de servicio"
        style={{ width: "460px" }}
        modal
        draggable={false}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-2">
          {/* Fila 1: Servicio — ancho completo */}
          <FormField label="Servicio">
            <Dropdown
              value={selectedServiceId}
              options={services.map((s) => ({
                label: s.sessions > 1 ? `${s.name} (${s.sessions} ses.)` : s.name,
                value: s.id,
              }))}
              onChange={(e) => handleServiceSelect(e.value)}
              placeholder="Selecciona un servicio"
              filter
              className="w-full"
            />
          </FormField>

          {/* Fila 2: Sesiones + Monto */}
          <div className="grid! grid-cols-2! gap-3">
            <FormField label="Total sesiones">
              <InputNumber
                value={totalSessions}
                onValueChange={(e) => setTotalSessions(e.value ?? 1)}
                min={1}
                max={500}
                showButtons
                className="w-full"
                inputClassName="w-full"
              />
            </FormField>

            <FormField label="Monto cobrado (COP)">
              <InputNumber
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
          </div>

          {/* Fila 3: Vencimiento — ancho completo */}
          <FormField label="Vence el (opcional)">
            <PrimeCalendarField
              name="expiresAt"
              defaultValue={null}
              className="w-full"
            />
          </FormField>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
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
            />
          </div>
        </form>
      </Dialog>
    </>
  );
}
