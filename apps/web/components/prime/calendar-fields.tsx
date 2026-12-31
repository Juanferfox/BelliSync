"use client";

import * as React from "react";
import { Calendar } from "@/lib/primereact";
import { cn } from "@/lib/utils";
import { parseYmdToDate, toYmd } from "@/lib/date-utils";

export function PrimeCalendarField({
  name,
  defaultValue,
  placeholder = "DD/MM/AAAA",
  className,
  maxDate,
}: {
  name: string;
  defaultValue?: string | null;
  placeholder?: string;
  className?: string;
  maxDate?: Date;
}) {
  const [date, setDate] = React.useState<Date | null>(() => parseYmdToDate(defaultValue));

  return (
    <>
      <Calendar
        value={date}
        onChange={(e) => setDate((e.value as Date | null) ?? null)}
        showIcon
        dateFormat="dd/mm/yy"
        placeholder={placeholder}
        maxDate={maxDate}
        className={cn("w-full", className)}
      />
      <input type="hidden" name={name} value={toYmd(date)} />
    </>
  );
}

export function PrimeCalendarControlled({
  value,
  onChange,
  placeholder = "DD/MM/AAAA",
  className,
  maxDate,
}: {
  value: string | null;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  maxDate?: Date;
}) {
  const dateValue = parseYmdToDate(value);

  return (
    <Calendar
      value={dateValue}
      onChange={(e) => onChange(toYmd((e.value as Date | null) ?? null))}
      showIcon
      dateFormat="dd/mm/yy"
      placeholder={placeholder}
      maxDate={maxDate}
      className={cn("w-full", className)}
    />
  );
}

export function PrimeCalendarRangeField({
  startName,
  endName,
  defaultStart,
  defaultEnd,
  placeholder = "DD/MM/AAAA - DD/MM/AAAA",
  className,
}: {
  startName: string;
  endName: string;
  defaultStart?: string | null;
  defaultEnd?: string | null;
  placeholder?: string;
  className?: string;
}) {
  const [dates, setDates] = React.useState<(Date | null)[] | null>(() => {
    const s = parseYmdToDate(defaultStart);
    const e = parseYmdToDate(defaultEnd);
    return s || e ? [s, e] : null;
  });

  const start = dates?.[0] ?? null;
  const end = dates?.[1] ?? null;

  return (
    <>
      <Calendar
        value={dates as any}
        onChange={(e) => setDates((e.value as any) ?? null)}
        selectionMode="range"
        readOnlyInput
        hideOnRangeSelection
        showIcon
        dateFormat="dd/mm/yy"
        placeholder={placeholder}
        className={cn("w-full", className)}
      />
      <input type="hidden" name={startName} value={toYmd(start)} />
      <input type="hidden" name={endName} value={toYmd(end)} />
    </>
  );
}

/**
 * Controlled date+time picker. Returns ISO UTC string via onChange.
 * Use in client components where you manage state with useState.
 */
export function PrimeCalendarDateTimeControlled({
  value,
  onChange,
  placeholder = "DD/MM/AAAA HH:MM",
  className,
  minDate,
}: {
  value: string | null;
  onChange: (iso: string) => void;
  placeholder?: string;
  className?: string;
  minDate?: Date;
}) {
  const dateValue = value ? new Date(value) : null;

  return (
    <Calendar
      value={dateValue}
      onChange={(e) => {
        const d = e.value as Date | null;
        onChange(d ? d.toISOString() : "");
      }}
      showIcon
      showTime
      hourFormat="12"
      dateFormat="dd/mm/yy"
      placeholder={placeholder}
      minDate={minDate}
      className={cn("w-full", className)}
    />
  );
}

/**
 * Date + time picker. Stores ISO-8601 UTC string in a hidden input.
 * Suitable for booking startAt fields.
 */
export function PrimeCalendarDateTimeField({
  name,
  defaultValue,
  placeholder = "DD/MM/AAAA HH:MM",
  className,
  minDate,
}: {
  name: string;
  defaultValue?: string | null;
  placeholder?: string;
  className?: string;
  minDate?: Date;
}) {
  const [date, setDate] = React.useState<Date | null>(() =>
    defaultValue ? new Date(defaultValue) : null,
  );

  // Convert local Date to ISO UTC string for the hidden input.
  const isoValue = date ? date.toISOString() : "";

  return (
    <>
      <Calendar
        value={date}
        onChange={(e) => setDate((e.value as Date | null) ?? null)}
        showIcon
        showTime
        hourFormat="12"
        dateFormat="dd/mm/yy"
        placeholder={placeholder}
        minDate={minDate}
        className={cn("w-full", className)}
      />
      <input type="hidden" name={name} value={isoValue} />
    </>
  );
}
