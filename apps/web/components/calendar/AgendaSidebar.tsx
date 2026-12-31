"use client";

import { useState } from "react";
import { Dropdown } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { MiniCalendar } from "./MiniCalendar";
import type { AgendaFilters, AgendaLocation, AgendaStaff } from "./types";

function monthOf(ymd: string): { year: number; month: number } {
  const [y, m] = ymd.split("-").map(Number) as [number, number];
  return { year: y, month: m };
}

function shiftMonth(year: number, month: number, delta: number) {
  const idx = year * 12 + (month - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

export function AgendaSidebar({
  filters,
  locations,
  staffOptions,
  todayYmd,
  bookingUrl,
  locale,
  labels,
  onChange,
}: {
  filters: AgendaFilters;
  locations: AgendaLocation[];
  staffOptions: AgendaStaff[];
  todayYmd: string;
  bookingUrl: string | null;
  locale: string;
  labels: Record<string, string>;
  onChange: (patch: Record<string, string | null>) => void;
}) {
  const base = monthOf(filters.date);
  const [monthOffset, setMonthOffset] = useState(0);
  const [copied, setCopied] = useState(false);

  const m1 = shiftMonth(base.year, base.month, monthOffset);
  const m2 = shiftMonth(base.year, base.month, monthOffset + 1);

  const statusOptions = [
    { label: labels["status-active"] ?? "Reservas activas", value: "active" },
    { label: labels["status-all"] ?? "Todas", value: "all" },
    { label: labels["status-pending"] ?? "Pendientes", value: "pending" },
    { label: labels["status-confirmed"] ?? "Confirmadas", value: "confirmed" },
    { label: labels["status-in_progress"] ?? "En progreso", value: "in_progress" },
    { label: labels["status-completed"] ?? "Completadas", value: "completed" },
    { label: labels["status-no_show"] ?? "No asistió", value: "no_show" },
  ];

  const copyLink = async () => {
    if (!bookingUrl) return;
    try {
      await navigator.clipboard.writeText(bookingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard no disponible */
    }
  };

  return (
    <div className="flex w-full flex-col gap-4 p-3">
      {/* Link público de reservas */}
      {bookingUrl && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
          <p className="m-0 text-xs font-bold text-900">
            {labels["share-link"] ?? "¡Comparte tu link y recibe citas!"}
          </p>
          <div className="mt-2 flex items-center gap-1">
            <span className="min-w-0 flex-1 truncate rounded-md border border-border/60 bg-card px-2 py-1.5 text-[11px] text-color-secondary">
              {bookingUrl.replace(/^https?:\/\//, "")}
            </span>
            <button
              type="button"
              onClick={copyLink}
              aria-label={labels["copy"] ?? "Copiar"}
              title={labels["copy"] ?? "Copiar"}
              className="
                shrink-0 cursor-pointer items-center justify-center
                rounded-lg border-0 bg-transparent p-0 transition-colors
                hover:bg-primary/10
              "
            >
              <i
                className={`pi ${
                  copied ? "pi-check text-green-500" : "pi-copy text-color-secondary"
                } text-sm`}
              />
            </button>
          </div>
        </div>
      )}

      {/* Filtros */}
      {locations.length > 1 && (
        <FormField label={labels["location"] ?? "Sucursal"} htmlFor="ag-location">
          <Dropdown
            inputId="ag-location"
            value={filters.locationId || null}
            options={locations.map((l) => ({ label: l.name, value: l.id }))}
            onChange={(e) => onChange({ location: e.value, staff: null })}
            className="w-full"
          />
        </FormField>
      )}

      <FormField label={labels["professional"] ?? "Profesional"} htmlFor="ag-staff">
        <Dropdown
          inputId="ag-staff"
          value={filters.staffId}
          options={[
            { label: labels["all-staff"] ?? "Todos", value: null },
            ...staffOptions.map((s) => ({ label: s.name, value: s.id })),
          ]}
          onChange={(e) => onChange({ staff: e.value ?? null })}
          filter
          className="w-full"
        />
      </FormField>

      <FormField label={labels["booking-status"] ?? "Estado de la reserva"} htmlFor="ag-status">
        <Dropdown
          inputId="ag-status"
          value={filters.status}
          options={statusOptions}
          onChange={(e) => onChange({ status: e.value === "active" ? null : e.value })}
          className="w-full"
        />
      </FormField>

      {/* Mini calendarios */}
      <div className="flex flex-col gap-4 border-t border-border/50 pt-3">
        <MiniCalendar
          year={m1.year}
          month={m1.month}
          selectedYmd={filters.date}
          todayYmd={todayYmd}
          locale={locale}
          onSelectDate={(ymd) => onChange({ date: ymd })}
          onPrevMonth={() => setMonthOffset((o) => o - 1)}
        />
        <MiniCalendar
          year={m2.year}
          month={m2.month}
          selectedYmd={filters.date}
          todayYmd={todayYmd}
          locale={locale}
          onSelectDate={(ymd) => onChange({ date: ymd })}
          onNextMonth={() => setMonthOffset((o) => o + 1)}
        />
      </div>
    </div>
  );
}
