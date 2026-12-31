"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button, Calendar, Dropdown } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { parseYmdToDate, toYmd } from "@/lib/date-utils";

export interface FilterOption {
  label: string;
  value: string;
}

/**
 * Barra de filtros estándar de los reportes: rango de fechas + dropdowns
 * opcionales. Aplica los filtros vía query params (el server refetchea).
 */
export function ReportFilters({
  from,
  to,
  locations,
  staff,
  statuses,
  categories,
  methods,
}: {
  from: string; // YYYY-MM-DD
  to: string;
  locations?: FilterOption[];
  staff?: FilterOption[];
  statuses?: FilterOption[];
  /** Categorías de gasto (query param `category`). */
  categories?: FilterOption[];
  /** Métodos de pago (query param `method`). */
  methods?: FilterOption[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [fromDate, setFromDate] = useState<Date | null>(parseYmdToDate(from));
  const [toDate, setToDate] = useState<Date | null>(parseYmdToDate(to));
  const [location, setLocation] = useState<string | null>(
    searchParams.get("location"),
  );
  const [staffId, setStaffId] = useState<string | null>(searchParams.get("staff"));
  const [status, setStatus] = useState<string | null>(searchParams.get("status"));
  const [category, setCategory] = useState<string | null>(searchParams.get("category"));
  const [method, setMethod] = useState<string | null>(searchParams.get("method"));

  const apply = () => {
    const params = new URLSearchParams();
    if (fromDate) params.set("from", toYmd(fromDate));
    if (toDate) params.set("to", toYmd(toDate));
    if (location) params.set("location", location);
    if (staffId) params.set("staff", staffId);
    if (status) params.set("status", status);
    if (category) params.set("category", category);
    if (method) params.set("method", method);
    router.push(`${pathname}?${params.toString()}`);
  };

  const clear = () => router.push(pathname);

  return (
    <div className="grid! items-end! gap-3 grid-cols-[repeat(auto-fit,minmax(180px,1fr))]!">
      <FormField label="Desde" htmlFor="rf-from">
        <Calendar
          inputId="rf-from"
          value={fromDate}
          onChange={(e) => setFromDate((e.value as Date | null) ?? null)}
          dateFormat="dd/mm/yy"
          showIcon
          className="w-full"
        />
      </FormField>
      <FormField label="Hasta" htmlFor="rf-to">
        <Calendar
          inputId="rf-to"
          value={toDate}
          onChange={(e) => setToDate((e.value as Date | null) ?? null)}
          dateFormat="dd/mm/yy"
          showIcon
          className="w-full"
        />
      </FormField>

      {locations && locations.length > 1 && (
        <FormField label="Sucursal" htmlFor="rf-location">
          <Dropdown
            inputId="rf-location"
            value={location}
            options={[{ label: "Todas", value: null as unknown as string }, ...locations]}
            onChange={(e) => setLocation(e.value ?? null)}
            className="w-full"
          />
        </FormField>
      )}

      {staff && staff.length > 0 && (
        <FormField label="Profesional" htmlFor="rf-staff">
          <Dropdown
            inputId="rf-staff"
            value={staffId}
            options={[{ label: "Todos", value: null as unknown as string }, ...staff]}
            onChange={(e) => setStaffId(e.value ?? null)}
            filter
            className="w-full"
          />
        </FormField>
      )}

      {statuses && statuses.length > 0 && (
        <FormField label="Estado" htmlFor="rf-status">
          <Dropdown
            inputId="rf-status"
            value={status}
            options={[{ label: "Todos", value: null as unknown as string }, ...statuses]}
            onChange={(e) => setStatus(e.value ?? null)}
            className="w-full"
          />
        </FormField>
      )}

      {categories && categories.length > 0 && (
        <FormField label="Categoría" htmlFor="rf-category">
          <Dropdown
            inputId="rf-category"
            value={category}
            options={[{ label: "Todas", value: null as unknown as string }, ...categories]}
            onChange={(e) => setCategory(e.value ?? null)}
            filter={categories.length > 8}
            className="w-full"
          />
        </FormField>
      )}

      {methods && methods.length > 0 && (
        <FormField label="Método de pago" htmlFor="rf-method">
          <Dropdown
            inputId="rf-method"
            value={method}
            options={[{ label: "Todos", value: null as unknown as string }, ...methods]}
            onChange={(e) => setMethod(e.value ?? null)}
            className="w-full"
          />
        </FormField>
      )}

      <div className="flex gap-2">
        <Button type="button" label="Aplicar" icon="pi pi-filter" size="small" onClick={apply} className="flex-1" />
        <Button type="button" label="Limpiar" outlined size="small" onClick={clear} className="flex-1" />
      </div>
    </div>
  );
}
