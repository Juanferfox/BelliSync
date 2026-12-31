"use client";

import { useMemo } from "react";

/**
 * Mini calendario mensual (lunes→domingo) sin dependencias.
 * Trabaja solo con strings "YYYY-MM-DD" — sin objetos Date con TZ del browser.
 */

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate(); // month 1-12
}

/** Día de la semana (0=lunes ... 6=domingo) del 1.º del mes. */
function firstWeekday(year: number, month: number): number {
  const dow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0=domingo
  return (dow + 6) % 7;
}

export function MiniCalendar({
  year,
  month, // 1-12
  selectedYmd,
  todayYmd,
  locale,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
}: {
  year: number;
  month: number;
  selectedYmd: string;
  todayYmd: string;
  locale: string;
  onSelectDate: (ymd: string) => void;
  onPrevMonth?: () => void;
  onNextMonth?: () => void;
}) {
  const monthLabel = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    return fmt.format(new Date(Date.UTC(year, month - 1, 15)));
  }, [year, month, locale]);

  const dayNames = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, {
      weekday: "short",
      timeZone: "UTC",
    });
    // 2024-01-01 fue lunes.
    return Array.from({ length: 7 }, (_, i) =>
      fmt.format(new Date(Date.UTC(2024, 0, 1 + i))).slice(0, 2),
    );
  }, [locale]);

  const cells: (number | null)[] = useMemo(() => {
    const blanks = Array.from({ length: firstWeekday(year, month) }, () => null);
    const days = Array.from({ length: daysInMonth(year, month) }, (_, i) => i + 1);
    return [...blanks, ...days];
  }, [year, month]);

  const ymdOf = (day: number) =>
    `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return (
    <div className="select-none">
      <div className="mb-1 flex items-center justify-between px-1">
        <span className="text-xs font-bold capitalize text-900">{monthLabel}</span>
        <span className="flex gap-0.5">
          {onPrevMonth && (
            <button
              type="button"
              onClick={onPrevMonth}
              className="cursor-pointer rounded border-0 bg-transparent px-1 py-0.5 text-xs text-color-secondary hover:bg-gray-100 dark:hover:bg-gray-800"
              aria-label="Mes anterior"
            >
              <i className="pi pi-chevron-left text-[10px]" />
            </button>
          )}
          {onNextMonth && (
            <button
              type="button"
              onClick={onNextMonth}
              className="cursor-pointer rounded border-0 bg-transparent px-1 py-0.5 text-xs text-color-secondary hover:bg-gray-100 dark:hover:bg-gray-800"
              aria-label="Mes siguiente"
            >
              <i className="pi pi-chevron-right text-[10px]" />
            </button>
          )}
        </span>
      </div>

      <div className="grid! grid-cols-7! gap-0.5 text-center">
        {dayNames.map((d, i) => (
          <span
            key={`h-${i}`}
            className="py-0.5 text-[9px] font-bold uppercase text-muted-foreground"
          >
            {d}
          </span>
        ))}
        {cells.map((day, i) =>
          day === null ? (
            <span key={`b-${i}`} />
          ) : (
            <button
              key={day}
              type="button"
              onClick={() => onSelectDate(ymdOf(day))}
              className={`cursor-pointer rounded-full border-0 p-1 text-[11px] leading-4 transition-colors ${
                ymdOf(day) === selectedYmd
                  ? "bg-primary font-bold text-primary-foreground"
                  : ymdOf(day) === todayYmd
                    ? "bg-primary/15 font-bold text-primary"
                    : "bg-transparent text-900 hover:bg-gray-100 dark:hover:bg-gray-800"
              }`}
            >
              {day}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
