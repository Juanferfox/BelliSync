"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Sidebar, Toast } from "@/lib/primereact";
import { AgendaHeader, type AgendaView } from "./AgendaHeader";
import { AgendaDayGrid, type GridColumn } from "./AgendaDayGrid";
import { AgendaSidebar } from "./AgendaSidebar";
import CalendarView from "./CalendarView";
import { BookingModal, type BookingDetail } from "./BookingModal";
import {
  QuickBookingModal,
  type QuickBookingSlot,
  type QuickFormData,
} from "./QuickBookingModal";
import {
  fetchBookingFormData,
  moveBookingFromGrid,
} from "@/app/(tenant)/calendar/actions";
import type {
  AgendaBooking,
  AgendaFilters,
  AgendaLocation,
  AgendaStaff,
  AgendaTimeOff,
  AvailabilityByStaffDay,
} from "./types";
import { addDaysYmd } from "@/lib/date-utils";
import { STATUS_DOT } from "./constants";

const LEGEND_STATUSES = [
  "pending",
  "confirmed",
  "in_progress",
  "completed",
  "no_show",
] as const;

export interface AgendaShellProps {
  filters: AgendaFilters;
  /** Staff de la sede seleccionada (sin aplicar el filtro de profesional). */
  staffList: AgendaStaff[];
  locations: AgendaLocation[];
  bookings: AgendaBooking[];
  availability: AvailabilityByStaffDay;
  timeOff: AgendaTimeOff[];
  gridStartMin: number;
  gridEndMin: number;
  tz: string;
  todayYmd: string;
  dateLabel: string;
  /** Días visibles en vista semana (vacío en otras vistas). */
  weekDays: { ymd: string; label: string }[];
  bookingUrl: string | null;
  locale: string;
  labels: Record<string, string>;
}

export default function AgendaShell({
  filters,
  staffList,
  locations,
  bookings,
  availability,
  timeOff,
  gridStartMin,
  gridEndMin,
  tz,
  todayYmd,
  dateLabel,
  weekDays,
  bookingUrl,
  locale,
  labels,
}: AgendaShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [refreshing, startRefresh] = useTransition();
  const [selected, setSelected] = useState<AgendaBooking | null>(null);
  const [mobileFilters, setMobileFilters] = useState(false);
  const [quickSlot, setQuickSlot] = useState<QuickBookingSlot | null>(null);
  const [quickData, setQuickData] = useState<QuickFormData | null>(null);
  const toast = useRef<Toast>(null);
  const [moving, setMoving] = useState(false);

  const handleDropBooking = useCallback(
    (bookingId: string, staffId: string, dayYmd: string, minutes: number) => {
      if (moving) return;
      setMoving(true);
      void moveBookingFromGrid({
        bookingId,
        newStaffId: staffId,
        dateYmd: dayYmd,
        startMin: minutes,
        locationId: filters.locationId,
      })
        .then((result) => {
          if ("error" in result) {
            toast.current?.show({
              severity: "warn",
              summary: labels["move-error"] ?? "No se pudo mover la cita",
              detail: result.error,
              life: 4000,
            });
          } else {
            toast.current?.show({
              severity: "success",
              summary: labels["move-success"] ?? "Cita reagendada",
              life: 2500,
            });
            router.refresh();
          }
        })
        .finally(() => setMoving(false));
    },
    [filters.locationId, labels, moving, router],
  );

  const dayLabelFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        weekday: "long",
        day: "2-digit",
        month: "long",
        timeZone: "UTC",
      }),
    [locale],
  );

  const openQuickBooking = useCallback(
    (staffId: string, staffName: string, dayYmd: string, startMin: number) => {
      setQuickSlot({
        staffId,
        staffName,
        dayYmd,
        startMin,
        dayLabel: dayLabelFmt.format(new Date(`${dayYmd}T12:00:00Z`)),
      });
      setQuickData(null);
      void fetchBookingFormData().then((d) => {
        if (!("error" in d)) setQuickData(d);
      });
    },
    [dayLabelFmt],
  );

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === "") params.delete(k);
        else params.set(k, v);
      }
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams],
  );

  // Auto-refresh suave cada 60s para ver citas nuevas de otros usuarios.
  useEffect(() => {
    const id = setInterval(() => router.refresh(), 60_000);
    return () => clearInterval(id);
  }, [router]);

  const navStep = filters.view === "week" ? 7 : 1;

  /** Staff a pintar en la grilla (aplica el filtro de profesional). */
  const gridStaff = useMemo(
    () =>
      filters.staffId
        ? staffList.filter((s) => s.id === filters.staffId)
        : staffList,
    [staffList, filters.staffId],
  );

  // ── Columnas de la grilla según vista ────────────────────────────────────
  const columns: GridColumn[] = useMemo(() => {
    if (filters.view === "week") {
      const staff = gridStaff[0];
      if (!staff) return [];
      return weekDays.map((d) => ({
        key: `${staff.id}:${d.ymd}`,
        staffId: staff.id,
        dayYmd: d.ymd,
        title: d.label,
        subtitle: staff.name,
      }));
    }
    return gridStaff.map((s) => ({
      key: `${s.id}:${filters.date}`,
      staffId: s.id,
      dayYmd: filters.date,
      title: s.name,
    }));
  }, [filters.view, filters.date, gridStaff, weekDays]);

  const gridBookings = useMemo(
    () =>
      filters.staffId
        ? bookings.filter((b) => b.staffId === filters.staffId)
        : bookings,
    [bookings, filters.staffId],
  );

  // ── Mapeo para la vista lista (componente legado conservado) ─────────────
  const listBookings = useMemo(
    () =>
      gridBookings.map((b) => ({
        id: b.id,
        title: b.staffName,
        start: b.startIso,
        end: b.endIso,
        bookingId: b.id,
        staffId: b.staffId,
        staffName: b.staffName,
        status: b.status,
        clientName: b.clientName,
        clientPhone: b.clientPhone,
        clientEmail: b.clientEmail,
        notes: b.notes,
        services: b.services,
      })),
    [gridBookings],
  );

  const selectedDetail: BookingDetail | null = selected
    ? {
        id: selected.id,
        staffName: selected.staffName,
        clientId: selected.clientId,
        clientName: selected.clientName,
        clientPhone: selected.clientPhone,
        clientEmail: selected.clientEmail,
        services: selected.services,
        start: selected.startIso,
        end: selected.endIso,
        status: selected.status,
        notes: selected.notes,
      }
    : null;

  const sidebar = (
    <AgendaSidebar
      filters={filters}
      locations={locations}
      staffOptions={staffList}
      todayYmd={todayYmd}
      bookingUrl={bookingUrl}
      locale={locale}
      labels={labels}
      onChange={(patch) => {
        setMobileFilters(false);
        updateParams(patch);
      }}
    />
  );

  return (
    <div className="flex items-stretch">
      {/* Sidebar desktop */}
      <aside className="hidden w-64 shrink-0 border-r border-border/60 lg:block">
        {sidebar}
      </aside>

      {/* Sidebar mobile (overlay) */}
      <Sidebar
        visible={mobileFilters}
        onHide={() => setMobileFilters(false)}
        className="w-80"
      >
        {sidebar}
      </Sidebar>

      <div className="flex min-w-0 flex-1 flex-col">
        <AgendaHeader
          dateLabel={dateLabel}
          view={filters.view}
          isToday={filters.date === todayYmd}
          refreshing={refreshing}
          labels={{
            today: labels["today"] ?? "Hoy",
            day: labels["day"] ?? "Día",
            week: labels["week"] ?? "Semana",
            list: labels["list"] ?? "Lista",
            newBooking: labels["new-booking"] ?? "Nueva cita",
          }}
          onToday={() => updateParams({ date: todayYmd })}
          onPrev={() =>
            updateParams({ date: addDaysYmd(filters.date, -navStep) })
          }
          onNext={() =>
            updateParams({ date: addDaysYmd(filters.date, navStep) })
          }
          onViewChange={(v: AgendaView) => updateParams({ view: v })}
          onRefresh={() => startRefresh(() => router.refresh())}
          onNewBooking={() => router.push("/calendar/new")}
          onToggleSidebar={() => setMobileFilters(true)}
        />

        {filters.view === "list" ? (
          <CalendarView
            bookings={listBookings}
            staffMembers={gridStaff}
            labels={{
              empty: labels["empty"] ?? "",
              noAppointments: labels["no-appointments"] ?? "",
            }}
          />
        ) : (
          <AgendaDayGrid
            columns={columns}
            bookings={gridBookings}
            availability={availability}
            timeOff={timeOff}
            gridStartMin={gridStartMin}
            gridEndMin={gridEndMin}
            tz={tz}
            labels={{
              unavailable: labels["unavailable"] ?? "No disponible",
              noStaff: labels["empty"] ?? "",
            }}
            onSelectBooking={setSelected}
            onCellClick={(col, minutes) => {
              const staff = staffList.find((s) => s.id === col.staffId);
              openQuickBooking(
                col.staffId,
                staff?.name ?? col.title,
                col.dayYmd,
                minutes,
              );
            }}
            onDropBooking={(bookingId, col, minutes) =>
              handleDropBooking(bookingId, col.staffId, col.dayYmd, minutes)
            }
          />
        )}

        {/* Leyenda de estados (didáctica) */}
        {filters.view !== "list" && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/50 px-3 py-2">
            {LEGEND_STATUSES.map((s) => (
              <span
                key={s}
                className="flex items-center gap-1.5 text-[11px] text-color-secondary"
              >
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full ${STATUS_DOT[s]}`}
                />
                {labels[`status-${s}`] ?? s}
              </span>
            ))}
          </div>
        )}
      </div>

      <Toast ref={toast} position="bottom-right" />

      {/* key fuerza el remonte para que el estado interno se resetee por cita */}
      <BookingModal
        key={selected?.id ?? "none"}
        booking={selectedDetail}
        tz={tz}
        onClose={() => setSelected(null)}
      />

      <QuickBookingModal
        key={
          quickSlot
            ? `${quickSlot.staffId}:${quickSlot.dayYmd}:${quickSlot.startMin}`
            : "qb-none"
        }
        slot={quickSlot}
        formData={quickData}
        locationId={filters.locationId}
        gridStartMin={gridStartMin}
        gridEndMin={gridEndMin}
        labels={labels}
        onClose={() => setQuickSlot(null)}
        onCreated={() => {
          setQuickSlot(null);
          router.refresh();
        }}
      />
    </div>
  );
}
