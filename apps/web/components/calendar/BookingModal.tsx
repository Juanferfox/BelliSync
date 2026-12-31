"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, Dropdown, InputTextarea } from "@/lib/primereact";
import { updateBookingStatus, updateBookingNotes, cancelBooking } from "@/app/(tenant)/calendar/actions";
import {
  SupplyAdjustDialog,
  type SupplyOverride,
} from "@/components/supplies/supply-adjust-dialog";

export interface BookingDetail {
  id: string;
  staffName: string;
  clientId?: string | null;
  clientName: string | null;
  clientPhone: string | null;
  clientEmail: string | null;
  services: string[];
  start: string;
  end: string;
  status: string;
  notes: string | null;
}

const STATUS_OPTIONS = [
  { label: "Pendiente",    value: "pending" },
  { label: "Confirmada",   value: "confirmed" },
  { label: "En progreso",  value: "in_progress" },
  { label: "Completada",   value: "completed" },
  { label: "No asistió",   value: "no_show" },
];

function formatDateTime(iso: string, tz: string) {
  return new Date(iso).toLocaleString("es-CO", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: tz,
  });
}

/** Solo dígitos, para construir el link de wa.me. */
function waNumber(phone: string): string {
  return phone.replace(/[^\d]/g, "");
}

export function BookingModal({
  booking,
  onClose,
  tz = "America/Bogota",
}: {
  booking: BookingDetail | null;
  onClose: () => void;
  /** Zona horaria de la sede (IANA) para mostrar las horas. */
  tz?: string;
}) {
  const [status, setStatus] = useState<string>(booking?.status ?? "confirmed");
  const [notes, setNotes] = useState<string>(booking?.notes ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [supplyOpen, setSupplyOpen] = useState(false);

  // Resincroniza el estado local cada vez que se abre una cita distinta. Sin
  // esto, las notas/estado de la cita anterior se "filtran" a la siguiente
  // porque useState solo toma el valor inicial al montar.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  if (booking && booking.id !== loadedId) {
    setLoadedId(booking.id);
    setStatus(booking.status ?? "confirmed");
    setNotes(booking.notes ?? "");
    setError(null);
  }

  if (!booking) return null;

  const persist = (supplyOverrides: SupplyOverride[] | null) => {
    setError(null);
    startTransition(async () => {
      const r1 = await updateBookingStatus(booking.id, status, supplyOverrides);
      if (r1 && "error" in r1) { setError(String(r1.error)); return; }
      const r2 = await updateBookingNotes(booking.id, notes);
      if (r2 && "error" in r2) { setError(String(r2.error)); return; }
      setSupplyOpen(false);
      onClose();
    });
  };

  const handleSave = () => {
    // Al completar se pregunta qué insumos se usaron realmente: cada clienta
    // consume distinto. En cualquier otro cambio de estado no aplica.
    const completingNow = status === "completed" && booking.status !== "completed";
    if (completingNow) {
      setError(null);
      setSupplyOpen(true);
      return;
    }
    persist(null);
  };

  const handleCancel = () => {
    if (!confirm("¿Cancelar esta cita? Esta acción no se puede deshacer.")) return;
    setError(null);
    startTransition(async () => {
      const r = await cancelBooking(booking.id, "Cancelada manualmente desde el calendario");
      if (r && "error" in r) { setError(String(r.error)); return; }
      onClose();
    });
  };

  return (
    <Dialog
      header="Detalle de la cita"
      visible={!!booking}
      onHide={onClose}
      style={{ width: "520px", maxWidth: "95vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      <div className="flex flex-column gap-4">
        {/* Info */}
        <div className="surface-50 rounded-xl p-3 flex flex-column gap-2 text-sm">
          <div className="flex gap-2">
            <i className="pi pi-calendar text-primary mt-0.5" />
            <div>
              <p className="m-0 font-semibold capitalize">{formatDateTime(booking.start, tz)}</p>
              <p className="m-0 text-xs text-color-secondary">
                hasta {new Date(booking.end).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", timeZone: tz })}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <i className="pi pi-user text-primary mt-0.5" />
            <p className="m-0 font-medium">{booking.staffName}</p>
          </div>
          {booking.clientName && (
            <div className="flex gap-2">
              <i className="pi pi-id-card text-primary mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="m-0 font-medium">{booking.clientName}</p>
                {booking.clientPhone && (
                  <p className="m-0 text-xs text-color-secondary">{booking.clientPhone}</p>
                )}
                {booking.clientEmail && (
                  <p className="m-0 text-xs text-color-secondary">{booking.clientEmail}</p>
                )}
              </div>
              <div className="flex items-start gap-1">
                {booking.clientPhone && (
                  <a
                    href={`https://wa.me/${waNumber(booking.clientPhone)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex size-8 items-center justify-center rounded-full text-green-600 no-underline hover:bg-green-50 dark:hover:bg-green-900/20"
                    title="Escribir por WhatsApp"
                  >
                    <i className="pi pi-whatsapp" />
                  </a>
                )}
                {booking.clientId && (
                  <a
                    href={`/clients/${booking.clientId}`}
                    className="flex size-8 items-center justify-center rounded-full text-primary no-underline hover:bg-primary/10"
                    title="Ver ficha del cliente"
                  >
                    <i className="pi pi-external-link" />
                  </a>
                )}
              </div>
            </div>
          )}
          {booking.services.length > 0 && (
            <div className="flex gap-2">
              <i className="pi pi-list text-primary mt-0.5" />
              <p className="m-0">{booking.services.join(", ")}</p>
            </div>
          )}
        </div>

        {/* Estado */}
        <div className="flex flex-column gap-1">
          <label className="text-sm font-semibold">Estado</label>
          <Dropdown
            value={status}
            options={STATUS_OPTIONS}
            onChange={(e) => setStatus(e.value)}
            className="w-full"
          />
        </div>

        {/* Notas */}
        <div className="flex flex-column gap-1">
          <label className="text-sm font-semibold">Notas</label>
          <InputTextarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className="w-full"
            placeholder="Observaciones de la cita..."
          />
        </div>

        {error && <p className="m-0 text-sm text-red-600">{error}</p>}

        {/* Acciones */}
        <div className="flex justify-content-between gap-2 pt-1">
          <Button
            label="Cancelar cita"
            outlined
            severity="danger"
            icon="pi pi-times"
            disabled={pending || booking.status === "cancelled"}
            onClick={handleCancel}
          />
          <div className="flex gap-2">
            <Button label="Cerrar" outlined onClick={onClose} disabled={pending} />
            <Button
              label="Guardar"
              icon="pi pi-check"
              loading={pending}
              disabled={pending}
              onClick={handleSave}
            />
          </div>
        </div>
      </div>

      <SupplyAdjustDialog
        visible={supplyOpen}
        source={{ kind: "booking", id: booking.id }}
        title="Insumos usados en esta cita"
        confirmLabel="Completar cita"
        pending={pending}
        onCancel={() => setSupplyOpen(false)}
        onConfirm={(overrides) => persist(overrides)}
      />
    </Dialog>
  );
}
