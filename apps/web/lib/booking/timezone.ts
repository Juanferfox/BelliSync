/**
 * Helpers de zona horaria para el motor de booking.
 *
 * El SaaS opera por defecto en Colombia (UTC-5, sin DST). Las
 * availability_rules guardan horas como "09:00" entendiéndose como
 * "hora local del negocio", no UTC. Estos helpers convierten esos
 * strings a instantes UTC para guardarlos en la BD.
 *
 * No se usa dep externa (date-fns-tz/luxon) — `Intl.DateTimeFormat` es
 * suficiente y nativo de Node 20+.
 */

export const DEFAULT_BUSINESS_TZ = "America/Bogota";

/**
 * Resuelve la zona horaria IANA de una sede. Si la sede no tiene zona
 * configurada (o no existe), devuelve el default del negocio.
 */
export async function getLocationTimezone(
  locationId: string | null | undefined,
): Promise<string> {
  if (!locationId) return DEFAULT_BUSINESS_TZ;
  const { db, locations } = await import("@vitalsync/db");
  const { eq } = await import("drizzle-orm");
  const loc = await db.query.locations.findFirst({
    where: eq(locations.id, locationId),
    columns: { timezone: true },
  });
  return loc?.timezone || DEFAULT_BUSINESS_TZ;
}

/** Offset de la zona dada respecto a UTC, en milisegundos, para un instante. */
function tzOffsetMs(tz: string, instant: Date): number {
  // toLocaleString con la TZ devuelve una representación textual del instante
  // en esa zona. Lo parseamos como si fuera UTC para calcular la diferencia.
  const utcText = instant.toLocaleString("en-US", { timeZone: "UTC" });
  const tzText = instant.toLocaleString("en-US", { timeZone: tz });
  return new Date(utcText).getTime() - new Date(tzText).getTime();
}

/**
 * Convierte una fecha + hora "local del negocio" a un instante UTC (Date).
 * `dateYMD` es "YYYY-MM-DD". `time` es "HH:MM" (o "HH:MM:SS"). `tz` es IANA.
 */
export function localToUtc(
  dateYMD: string,
  time: string,
  tz: string = DEFAULT_BUSINESS_TZ,
): Date {
  const [yStr, mStr, dStr] = dateYMD.split("-");
  const [hStr, minStr] = time.split(":");
  const y = Number(yStr);
  const mo = Number(mStr) - 1;
  const d = Number(dStr);
  const h = Number(hStr);
  const min = Number(minStr);

  // Construimos la fecha "ingenua" como si fuera UTC.
  const naive = new Date(Date.UTC(y, mo, d, h, min, 0));
  // Ajustamos por el offset real de la TZ en ese instante (maneja DST si existe).
  const offset = tzOffsetMs(tz, naive);
  return new Date(naive.getTime() + offset);
}

/** Devuelve el día de la semana (0=domingo) de `dateYMD` en la zona dada. */
export function dayOfWeekInTz(
  dateYMD: string,
  tz: string = DEFAULT_BUSINESS_TZ,
): number {
  // Tomamos mediodía local para evitar caer cerca del corte de día por offset.
  const noonUtc = localToUtc(dateYMD, "12:00", tz);
  const wd = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: tz,
  }).format(noonUtc);
  const map: Record<string, number> = {
    Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
  };
  return map[wd] ?? 0;
}
