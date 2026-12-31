"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AgendaBooking,
  AgendaTimeOff,
  AvailabilityByStaffDay,
  AvailabilityWindow,
} from "./types";
import { AppointmentCard } from "./AppointmentCard";
import { UnavailableBlock } from "./UnavailableBlock";
import { minutesToLabel, minutesToPx, PX_PER_HOUR, SNAP_MINUTES } from "./constants";
import { utcToLocalParts } from "@/lib/date-utils";

/**
 * Columna genérica de la grilla:
 * - Vista día:    una columna por profesional (mismo dayYmd).
 * - Vista semana: una columna por día (mismo staffId).
 */
export interface GridColumn {
  key: string;
  staffId: string;
  dayYmd: string;
  title: string;
  subtitle?: string;
}

/** Asigna "carriles" a citas que se solapan para pintarlas lado a lado. */
function layoutLanes(
  items: AgendaBooking[],
): Map<string, { lane: number; lanes: number }> {
  const sorted = [...items].sort(
    (a, b) => a.startMin - b.startMin || a.endMin - b.endMin,
  );
  const result = new Map<string, { lane: number; lanes: number }>();

  let cluster: AgendaBooking[] = [];
  let clusterEnd = -1;
  let laneEnds: number[] = [];

  const flush = () => {
    const lanes = laneEnds.length || 1;
    for (const b of cluster) {
      const r = result.get(b.id);
      if (r) r.lanes = lanes;
    }
    cluster = [];
    laneEnds = [];
  };

  for (const b of sorted) {
    if (cluster.length > 0 && b.startMin >= clusterEnd) flush();

    let lane = laneEnds.findIndex((end) => end <= b.startMin);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(b.endMin);
    } else {
      laneEnds[lane] = b.endMin;
    }
    cluster.push(b);
    result.set(b.id, { lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, b.endMin);
  }
  flush();

  return result;
}

/** Complemento de las ventanas disponibles dentro del rango de la grilla. */
function unavailableRanges(
  windows: AvailabilityWindow[],
  gridStart: number,
  gridEnd: number,
): AvailabilityWindow[] {
  const sorted = [...windows]
    .map((w) => ({
      start: Math.max(w.start, gridStart),
      end: Math.min(w.end, gridEnd),
    }))
    .filter((w) => w.end > w.start)
    .sort((a, b) => a.start - b.start);

  const gaps: AvailabilityWindow[] = [];
  let cursor = gridStart;
  for (const w of sorted) {
    if (w.start > cursor) gaps.push({ start: cursor, end: w.start });
    cursor = Math.max(cursor, w.end);
  }
  if (cursor < gridEnd) gaps.push({ start: cursor, end: gridEnd });
  return gaps;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function AgendaDayGrid({
  columns,
  bookings,
  availability,
  timeOff,
  gridStartMin,
  gridEndMin,
  tz,
  labels,
  onSelectBooking,
  onCellClick,
  onDropBooking,
}: {
  columns: GridColumn[];
  bookings: AgendaBooking[];
  availability: AvailabilityByStaffDay;
  timeOff: AgendaTimeOff[];
  gridStartMin: number;
  gridEndMin: number;
  tz: string;
  labels: { unavailable: string; noStaff: string };
  onSelectBooking: (b: AgendaBooking) => void;
  onCellClick?: (col: GridColumn, minutes: number) => void;
  onDropBooking?: (bookingId: string, col: GridColumn, minutes: number) => void;
}) {
  const totalPx = minutesToPx(gridEndMin - gridStartMin);

  // ── Línea de "ahora" (solo client, evita mismatch de hidratación) ────────
  const [now, setNow] = useState<{ ymd: string; minutes: number } | null>(null);
  useEffect(() => {
    const tick = () => setNow(utcToLocalParts(new Date(), tz));
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [tz]);

  // ── Auto-scroll a la hora útil al montar / cambiar de día ────────────────
  // La grilla muestra las 24h con scroll; al entrar se centra en "ahora" (si
  // hoy está visible) o en el inicio de la jornada laboral.
  const scrollRef = useRef<HTMLDivElement>(null);
  const columnsKey = columns.map((c) => c.key).join("|");
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    let target: number | null = null;

    const local = utcToLocalParts(new Date(), tz);
    if (columns.some((c) => c.dayYmd === local.ymd)) {
      target = local.minutes;
    } else {
      for (const c of columns) {
        for (const w of availability[c.staffId]?.[c.dayYmd] ?? []) {
          target = target === null ? w.start : Math.min(target, w.start);
        }
      }
    }
    if (target === null) target = 8 * 60;

    // 60px de aire por encima de la hora objetivo.
    el.scrollTop = Math.max(minutesToPx(target - gridStartMin) - 60, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columnsKey, tz]);

  // ── Drag & drop (id de la cita arrastrada) ───────────────────────────────
  const draggingId = useRef<string | null>(null);
  const [dragOver, setDragOver] = useState<{ key: string; min: number } | null>(
    null,
  );

  const bookingsByColumn = useMemo(() => {
    const map = new Map<string, AgendaBooking[]>();
    for (const col of columns) map.set(col.key, []);
    for (const b of bookings) {
      const col = columns.find(
        (c) => c.staffId === b.staffId && c.dayYmd === b.dayYmd,
      );
      if (col) map.get(col.key)!.push(b);
    }
    return map;
  }, [columns, bookings]);

  const hourMarks = useMemo(() => {
    const marks: number[] = [];
    for (
      let m = Math.ceil(gridStartMin / 60) * 60;
      m <= gridEndMin;
      m += 60
    ) {
      marks.push(m);
    }
    return marks;
  }, [gridStartMin, gridEndMin]);

  if (columns.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center px-4 text-center text-sm text-muted-foreground">
        {labels.noStaff}
      </div>
    );
  }

  const minutesFromPointer = (e: React.MouseEvent | React.DragEvent, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const raw = gridStartMin + (y / PX_PER_HOUR) * 60;
    const snapped = Math.round(raw / SNAP_MINUTES) * SNAP_MINUTES;
    return Math.min(
      Math.max(snapped, gridStartMin),
      gridEndMin - SNAP_MINUTES,
    );
  };

  return (
    <div
      ref={scrollRef}
      className="overflow-auto overscroll-contain"
      style={{ maxHeight: "calc(100vh - 240px)", minHeight: "420px" }}
    >
      <div className="min-w-fit">
        {/* ── Header de columnas ─────────────────────────────────────────── */}
        <div className="sticky top-0 z-30 flex border-b border-border/70 bg-card/95 backdrop-blur">
          <div className="w-14 shrink-0 border-r border-border/50" />
          {columns.map((col) => (
            <div
              key={col.key}
              className="flex min-w-[200px] flex-1 flex-col items-center gap-1 border-r border-border/40 px-2 py-3"
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-gray-200 text-xs font-bold text-gray-600 dark:bg-gray-700 dark:text-gray-200">
                {initials(col.title)}
              </span>
              <span className="max-w-full truncate text-xs font-semibold text-900">
                {col.title}
              </span>
              {col.subtitle && (
                <span className="text-[10px] text-muted-foreground">
                  {col.subtitle}
                </span>
              )}
            </div>
          ))}
        </div>

        {/* ── Cuerpo: regla horaria + columnas ───────────────────────────── */}
        <div className="flex">
          {/* Regla de horas */}
          <div
            className="relative w-14 shrink-0 border-r border-border/50"
            style={{ height: totalPx }}
          >
            {hourMarks
              .filter((m) => m < gridEndMin)
              .map((m) => (
                <span
                  key={m}
                  className={`absolute right-1.5 text-[10px] font-medium text-muted-foreground ${
                    m === gridStartMin ? "" : "-translate-y-1/2"
                  }`}
                  style={{
                    top: minutesToPx(m - gridStartMin) + (m === gridStartMin ? 2 : 0),
                  }}
                >
                  {minutesToLabel(m)}
                </span>
              ))}
          </div>

          {columns.map((col) => {
            const colBookings = bookingsByColumn.get(col.key) ?? [];
            const lanes = layoutLanes(colBookings);
            const windows = availability[col.staffId]?.[col.dayYmd] ?? [];
            const gaps = unavailableRanges(windows, gridStartMin, gridEndMin);
            const offs = timeOff.filter(
              (t) => t.staffId === col.staffId && t.dayYmd === col.dayYmd,
            );
            const isToday = now?.ymd === col.dayYmd;
            const showNowLine =
              isToday &&
              now &&
              now.minutes >= gridStartMin &&
              now.minutes <= gridEndMin;

            return (
              <div
                key={col.key}
                role="presentation"
                className="relative min-w-[200px] flex-1 cursor-pointer border-r border-border/40"
                style={{ height: totalPx }}
                onClick={(e) => {
                  if (!onCellClick) return;
                  // Solo clicks directos sobre la celda (no sobre una cita).
                  if ((e.target as HTMLElement).closest("button")) return;
                  onCellClick(col, minutesFromPointer(e, e.currentTarget));
                }}
                onDragOver={(e) => {
                  if (!onDropBooking || !draggingId.current) return;
                  e.preventDefault();
                  setDragOver({
                    key: col.key,
                    min: minutesFromPointer(e, e.currentTarget),
                  });
                }}
                onDragLeave={() =>
                  setDragOver((d) => (d?.key === col.key ? null : d))
                }
                onDrop={(e) => {
                  if (!onDropBooking || !draggingId.current) return;
                  e.preventDefault();
                  const min = minutesFromPointer(e, e.currentTarget);
                  onDropBooking(draggingId.current, col, min);
                  draggingId.current = null;
                  setDragOver(null);
                }}
              >
                {/* Líneas de hora y media hora */}
                {hourMarks.map((m) => (
                  <div key={m} aria-hidden="true">
                    <div
                      className="pointer-events-none absolute inset-x-0 border-t border-border/40"
                      style={{ top: minutesToPx(m - gridStartMin) }}
                    />
                    {m + 30 < gridEndMin && (
                      <div
                        className="pointer-events-none absolute inset-x-0 border-t border-dashed border-border/25"
                        style={{ top: minutesToPx(m + 30 - gridStartMin) }}
                      />
                    )}
                  </div>
                ))}

                {/* No disponible (fuera del horario laboral) */}
                {gaps.map((g, i) => (
                  <UnavailableBlock
                    key={`gap-${i}`}
                    label={labels.unavailable}
                    style={{
                      top: minutesToPx(g.start - gridStartMin),
                      height: minutesToPx(g.end - g.start),
                    }}
                  />
                ))}

                {/* Time off (bloqueos) */}
                {offs.map((t) => (
                  <UnavailableBlock
                    key={t.id}
                    label={labels.unavailable}
                    reason={t.reason}
                    style={{
                      top: minutesToPx(
                        Math.max(t.startMin, gridStartMin) - gridStartMin,
                      ),
                      height: minutesToPx(
                        Math.min(t.endMin, gridEndMin) -
                          Math.max(t.startMin, gridStartMin),
                      ),
                    }}
                  />
                ))}

                {/* Indicador de drop */}
                {dragOver?.key === col.key && (
                  <div
                    className="pointer-events-none absolute inset-x-0.5 z-30 flex h-0.5 items-center bg-primary"
                    style={{ top: minutesToPx(dragOver.min - gridStartMin) }}
                  >
                    <span className="rounded bg-primary px-1 py-0.5 text-[9px] font-bold text-primary-foreground">
                      {minutesToLabel(dragOver.min)}
                    </span>
                  </div>
                )}

                {/* Citas */}
                {colBookings.map((b) => {
                  const lane = lanes.get(b.id) ?? { lane: 0, lanes: 1 };
                  const start = Math.max(b.startMin, gridStartMin);
                  const end = Math.min(Math.max(b.endMin, start + 15), gridEndMin);
                  const widthPct = 100 / lane.lanes;
                  return (
                    <AppointmentCard
                      key={b.id}
                      booking={b}
                      onClick={() => onSelectBooking(b)}
                      draggable={!!onDropBooking}
                      onDragStart={(e) => {
                        draggingId.current = b.id;
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", b.id);
                      }}
                      onDragEnd={() => {
                        draggingId.current = null;
                        setDragOver(null);
                      }}
                      style={{
                        top: minutesToPx(start - gridStartMin) + 1,
                        height: Math.max(minutesToPx(end - start) - 2, 18),
                        left: `calc(${lane.lane * widthPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                        zIndex: 10,
                      }}
                    />
                  );
                })}

                {/* Línea de ahora */}
                {showNowLine && (
                  <div
                    className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-red-500"
                    style={{ top: minutesToPx(now.minutes - gridStartMin) }}
                  >
                    <span className="absolute -left-0.5 -top-[5px] size-2 rounded-full bg-red-500" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
