"use client";

import { useState, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button, Dropdown, MultiSelect, InputTextarea, Calendar } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { createBooking, fetchAvailableSlots } from "@/app/(tenant)/calendar/actions";

import { BookingClientSelector } from "@/components/booking/booking-client-selector";
import { PackageSessionPicker } from "@/components/booking/package-session-picker";
import type { BookablePackageSession } from "@/lib/booking/package-sessions";

type Client   = { id: string; name: string; phone: string | null };
type Staff    = { id: string; name: string };
type Location = { id: string; name: string };
type Service  = { id: string; name: string; durationMinutes: number };

function formatLocalTime(isoUtc: string, tz: string): string {
  return new Date(isoUtc).toLocaleTimeString("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: tz,
  });
}

function toDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function NewBookingForm({
  clients,
  staffMembers,
  locationList,
  serviceList,
}: {
  clients: Client[];
  staffMembers: Staff[];
  locationList: Location[];
  serviceList: Service[];
}) {
  const router = useRouter();
  const [clientId, setClientId]             = useState<string | null>(null);
  const [staffId, setStaffId]               = useState<string | null>(null);
  const [locationId, setLocationId]         = useState<string | null>(null);
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [packageSession, setPackageSession] = useState<BookablePackageSession | null>(null);
  const [selectedDate, setSelectedDate]     = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot]     = useState<string | null>(null);
  const [slots, setSlots]                   = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots]     = useState(false);
  const [notes, setNotes]                   = useState("");
  const [error, setError]                   = useState<string | null>(null);
  const [pending, startTransition]          = useTransition();

  const staffOptions    = staffMembers.map((s) => ({ label: s.name, value: s.id }));
  const locationOptions = locationList.map((l) => ({ label: l.name, value: l.id }));
  const serviceOptions  = serviceList.map((s) => ({
    label: `${s.name} (${s.durationMinutes} min)`,
    value: s.id,
  }));

  const canFetchSlots = !!staffId && !!locationId && selectedServices.length > 0 && !!selectedDate;
  const canSubmit = canFetchSlots && !!selectedSlot;

  useEffect(() => {
    let current = true;
    setSlots([]);
    setSelectedSlot(null);
    if (!staffId || !locationId || selectedServices.length === 0 || !selectedDate) {
      setLoadingSlots(false);
      return;
    }
    setLoadingSlots(true);
    fetchAvailableSlots(staffId, locationId, selectedServices, toDateString(selectedDate))
      .then((result) => {
        if (!current) return;
        if ("slots" in result) setSlots(result.slots);
        else setError(result.error);
      }).catch(() => { if (current) setError("No se pudieron cargar los horarios. Intenta de nuevo."); })
      .finally(() => { if (current) setLoadingSlots(false); });
    return () => { current = false; };
  }, [staffId, locationId, selectedServices, selectedDate]);

  const slotOptions = slots.map((s) => ({
    label: formatLocalTime(s, "America/Bogota"),
    value: s,
  }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);

    startTransition(async () => {
      const fd = new FormData();
      if (clientId) fd.set("clientId", clientId);
      if (packageSession) fd.set("packageSessionId", packageSession.id);
      fd.set("staffId", staffId!);
      fd.set("locationId", locationId!);
      fd.set("startAt", selectedSlot!);
      selectedServices.forEach((id) => fd.append("serviceIds", id));
      if (notes) fd.set("notes", notes);

      const result = await createBooking(fd);
      if (result && "error" in result) {
        setError(typeof result.error === "string" ? result.error : "Error al guardar la cita");
        return;
      }
      router.push("/calendar");
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="grid! grid-cols-1! gap-4 p-5 sm:grid-cols-2! lg:grid-cols-3!"
    >
      {/* Fila 1 en desktop: Cliente · Profesional · Sede */}
      <FormField label="Cliente (opcional)" htmlFor="nb-client">
        <BookingClientSelector inputId="nb-client" clients={clients} value={clientId} disabled={pending}
          onChange={(id) => {
            setClientId(id);
            if (packageSession) { setPackageSession(null); setSelectedServices([]); setSelectedDate(null); }
          }} />
      </FormField>

      {/* Profesional */}
      <FormField label="Profesional *" htmlFor="nb-staff">
        <Dropdown
          inputId="nb-staff"
          value={staffId}
          options={staffOptions}
          onChange={(e) => { setStaffId(e.value); setSelectedDate(null); }}
          placeholder="Seleccionar..."
          filter
          className="w-full"
        />
      </FormField>

      {/* Sede */}
      <FormField label="Sede *" htmlFor="nb-location">
        <Dropdown
          inputId="nb-location"
          value={locationId}
          options={locationOptions}
          onChange={(e) => { setLocationId(e.value); setSelectedDate(null); }}
          placeholder="Seleccionar..."
          className="w-full"
        />
      </FormField>

      <div className="sm:col-span-2! lg:col-span-3!">
        <PackageSessionPicker clientId={clientId} value={packageSession} disabled={pending}
          onChange={(session) => { setPackageSession(session); setSelectedServices(session ? [session.serviceId] : []); setSelectedDate(null); }} />
      </div>

      {/* Fila 2 en desktop: Servicios · Fecha · Hora */}
      <FormField label={packageSession ? "Servicio incluido" : "Servicios *"} htmlFor="nb-services">
        <MultiSelect
          inputId="nb-services"
          value={selectedServices}
          options={packageSession ? [{ label: `${packageSession.serviceName} (${packageSession.durationMinutes} min)`, value: packageSession.serviceId }] : serviceOptions}
          disabled={!!packageSession || pending}
          onChange={(e) => { setSelectedServices(e.value); setSelectedDate(null); }}
          placeholder="Seleccionar servicios..."
          display="chip"
          filter
          className="w-full"
        />
      </FormField>

      {/* Fecha y hora lado a lado: menos scroll, lectura natural */}
      <div>
        <FormField label="Fecha *" htmlFor="nb-date">
          <Calendar
            inputId="nb-date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.value as Date | null)}
            dateFormat="dd/mm/yy"
            placeholder="DD/MM/AAAA"
            minDate={new Date()}
            showIcon
            disabled={!staffId || !locationId || selectedServices.length === 0}
            className="w-full"
          />
        </FormField>
        {!staffId || !locationId || selectedServices.length === 0 ? (
          <p className="m-0 mt-1 text-xs text-color-secondary">
            Selecciona profesional, sede y servicios para ver la fecha.
          </p>
        ) : null}
      </div>

      <div>
        <FormField label="Hora disponible *" htmlFor="nb-slot">
          <Dropdown
            inputId="nb-slot"
            value={selectedSlot}
            options={slotOptions}
            onChange={(e) => setSelectedSlot(e.value)}
            placeholder={
              !selectedDate
                ? "Primero elige una fecha"
                : loadingSlots
                ? "Cargando horarios..."
                : slots.length === 0
                ? "Sin disponibilidad ese día"
                : "Seleccionar hora..."
            }
            disabled={!selectedDate || loadingSlots || slots.length === 0}
            className="w-full"
          />
        </FormField>
        {selectedDate && !loadingSlots && slots.length === 0 && (
          <p className="m-0 mt-1 text-xs text-red-600">
            El profesional no tiene disponibilidad ese día. Prueba otra fecha.
          </p>
        )}
      </div>

      {/* Notas: única a todo el ancho */}
      <div className="sm:col-span-2! lg:col-span-3!">
        <FormField label="Notas (opcional)" htmlFor="nb-notes">
          <InputTextarea
            id="nb-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className="w-full"
            placeholder="Observaciones de la cita..."
          />
        </FormField>
      </div>

      {error && (
        <div className="sm:col-span-2! lg:col-span-3!">
          <p className="m-0 text-sm text-red-600">{error}</p>
        </div>
      )}

      <div className="sm:col-span-2! lg:col-span-3! flex justify-end gap-2 mb-3">
        <Button
          type="button"
          outlined
          label="Cancelar"
          onClick={() => router.push("/calendar")}
          disabled={pending}
        />
        <Button
          type="submit"
          icon="pi pi-calendar-plus"
          label="Agendar cita"
          loading={pending}
          disabled={!canSubmit || pending}
        />
      </div>
    </form>
  );
}
