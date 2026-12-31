"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Button,
  Dialog,
  Dropdown,
  InputTextarea,
  MultiSelect,
} from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { createBookingFromGrid } from "@/app/(tenant)/calendar/actions";
import { minutesToLabel, SNAP_MINUTES } from "./constants";

import { BookingClientSelector } from "@/components/booking/booking-client-selector";
import { PackageSessionPicker } from "@/components/booking/package-session-picker";
import type { BookablePackageSession } from "@/lib/booking/package-sessions";

export interface QuickBookingSlot {
  staffId: string;
  staffName: string;
  dayYmd: string;
  startMin: number;
  dayLabel: string;
}

export interface QuickFormData {
  clients: { id: string; name: string; phone: string | null }[];
  services: { id: string; name: string; durationMinutes: number }[];
}

/**
 * Modal de creación rápida: se abre al hacer click en una celda libre de la
 * grilla con profesional, día y hora precargados.
 */
export function QuickBookingModal({
  slot,
  formData,
  locationId,
  gridStartMin,
  gridEndMin,
  labels,
  onClose,
  onCreated,
}: {
  slot: QuickBookingSlot | null;
  formData: QuickFormData | null;
  locationId: string;
  gridStartMin: number;
  gridEndMin: number;
  labels: Record<string, string>;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [clientId, setClientId] = useState<string | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [packageSession, setPackageSession] = useState<BookablePackageSession | null>(null);
  const [startMin, setStartMin] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const effectiveStart = startMin ?? slot?.startMin ?? 0;

  const durationMin = useMemo(() => {
    if (packageSession) return packageSession.durationMinutes;
    if (!formData) return 0;
    return serviceIds.reduce((sum, id) => {
      const svc = formData.services.find((s) => s.id === id);
      return sum + (svc?.durationMinutes ?? 0);
    }, 0);
  }, [serviceIds, formData, packageSession]);

  const timeOptions = useMemo(() => {
    const opts: { label: string; value: number }[] = [];
    for (let m = gridStartMin; m < gridEndMin; m += SNAP_MINUTES) {
      opts.push({ label: minutesToLabel(m), value: m });
    }
    return opts;
  }, [gridStartMin, gridEndMin]);

  if (!slot) return null;

  const serviceOptions = (formData?.services ?? []).map((s) => ({
    label: `${s.name} (${s.durationMinutes} min)`,
    value: s.id,
  }));

  const handleSubmit = () => {
    if (serviceIds.length === 0) return;
    setError(null);
    startTransition(async () => {
      const result = await createBookingFromGrid({
        clientId,
        packageSessionId: packageSession?.id,
        staffId: slot.staffId,
        locationId,
        serviceIds,
        notes: notes || null,
        dateYmd: slot.dayYmd,
        startMin: effectiveStart,
      });
      if ("error" in result) {
        setError(
          typeof result.error === "string"
            ? result.error
            : (labels["quick-error"] ?? "No se pudo crear la cita"),
        );
        return;
      }
      onCreated();
    });
  };

  return (
    <Dialog
      header={labels["new-booking"] ?? "Nueva cita"}
      visible={!!slot}
      onHide={onClose}
      style={{ width: "480px", maxWidth: "95vw" }}
      dismissableMask
    >
      <div className="flex flex-column gap-3 pt-1">
        {/* Resumen del hueco elegido */}
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
          <span className="font-bold text-900">{slot.staffName}</span>
          <span className="mx-1 text-color-secondary">·</span>
          <span className="capitalize text-color-secondary">{slot.dayLabel}</span>
          {durationMin > 0 && (
            <span className="ml-1 text-color-secondary">
              · {minutesToLabel(effectiveStart)} –{" "}
              {minutesToLabel(Math.min(effectiveStart + durationMin, 24 * 60 - 1))}
            </span>
          )}
        </div>

        <div className="grid! grid-cols-2! gap-3">
          <FormField label={labels["time"] ?? "Hora"} htmlFor="qb-time">
            <Dropdown
              inputId="qb-time"
              value={effectiveStart}
              options={timeOptions}
              onChange={(e) => setStartMin(e.value)}
              filter
              className="w-full"
            />
          </FormField>

          <FormField
            label={labels["client-optional"] ?? "Cliente (opcional)"}
            htmlFor="qb-client"
          >
            <BookingClientSelector inputId="qb-client" clients={formData?.clients ?? []} value={clientId} disabled={!formData || pending}
              onChange={(id) => {
                setClientId(id);
                if (packageSession) { setPackageSession(null); setServiceIds([]); }
              }} />
          </FormField>
        </div>

        <PackageSessionPicker clientId={clientId} value={packageSession} disabled={pending}
          onChange={(session) => { setPackageSession(session); setServiceIds(session ? [session.serviceId] : []); }} />

        <FormField label={`${labels["services"] ?? "Servicios"} *`} htmlFor="qb-services">
          <MultiSelect
            inputId="qb-services"
            value={serviceIds}
            options={packageSession ? [{ label: packageSession.serviceName, value: packageSession.serviceId }] : serviceOptions}
            onChange={(e) => setServiceIds(e.value)}
            placeholder={formData ? "Seleccionar servicios..." : "Cargando..."}
            display="chip"
            filter
            disabled={!formData || !!packageSession || pending}
            className="w-full"
          />
        </FormField>

        <FormField
          label={labels["notes-optional"] ?? "Notas (opcional)"}
          htmlFor="qb-notes"
        >
          <InputTextarea
            id="qb-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            className="w-full"
          />
        </FormField>

        {error && <p className="m-0 text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            outlined
            label={labels["cancel"] ?? "Cancelar"}
            onClick={onClose}
            disabled={pending}
          />
          <Button
            type="button"
            icon="pi pi-calendar-plus"
            label={labels["create"] ?? "Agendar"}
            loading={pending}
            disabled={serviceIds.length === 0 || pending}
            onClick={handleSubmit}
          />
        </div>
      </div>
    </Dialog>
  );
}
