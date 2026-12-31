/**
 * Pure date/time utility functions.
 * All deterministic — no locale-dependent output — to avoid hydration mismatches.
 */

/** Parse YYYY-MM-DD string to a local Date (no timezone shift). */
export function parseYmdToDate(value?: string | null): Date | null {
  if (!value) return null;
  const [y, m, d] = value.split("-").map((v) => Number(v));
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

/** Serialize a Date to YYYY-MM-DD string. */
export function toYmd(value: Date | null): string {
  if (!value) return "";
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, "0");
  const d = String(value.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Format an ISO datetime to HH:MM in America/Bogotá (UTC-5, no DST).
 * Deterministic on both server and client — avoids toLocaleTimeString.
 */
export function formatTime(iso: string): string {
  const date = new Date(iso);
  const offsetMs = -5 * 60 * 60 * 1000; // Bogotá UTC-5
  const local = new Date(date.getTime() + offsetMs);
  const h = String(local.getUTCHours()).padStart(2, "0");
  const m = String(local.getUTCMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

/** Format a Date to a short day string (e.g. "lun. 03 jun.") in es-CO. */
export function formatDay(d: Date): string {
  return d.toLocaleDateString("es-CO", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}

/**
 * Convierte un instante UTC a sus partes "locales" en la zona IANA dada:
 * `ymd` ("YYYY-MM-DD") y `minutes` (minutos desde medianoche local).
 * Puro y determinista — seguro tanto en server como en client.
 */
export function utcToLocalParts(
  instant: Date,
  tz: string,
): { ymd: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(instant);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  // Algunos runtimes devuelven "24" para medianoche con hour12:false.
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));

  return {
    ymd: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: hour * 60 + minute,
  };
}

/** Suma `days` días a una fecha "YYYY-MM-DD" (aritmética pura de calendario). */
export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d + days));
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${mm}-${dd}`;
}

/**
 * Calculate age in years from a YYYY-MM-DD date-of-birth string.
 * Returns null if dob is empty/null.
 */
export function calcAge(dob: string | null): number | null {
  if (!dob) return null;
  // `new Date("YYYY-MM-DD")` parsea como medianoche UTC: en Colombia (UTC-5)
  // eso cae el día anterior y la edad subía un año antes de tiempo. Hay que
  // interpretar la fecha de nacimiento como fecha local.
  const birth = parseYmdToDate(dob);
  if (!birth) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

/** calcAge formatted as a display string — "—" when no dob. */
export function calcAgeLabel(dob: string | null): string {
  const age = calcAge(dob);
  return age === null ? "—" : String(age);
}
