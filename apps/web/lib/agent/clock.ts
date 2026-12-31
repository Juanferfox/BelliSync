import { utcToLocalParts } from "@/lib/date-utils";

/** Contexto renovado en cada turno; las fechas del historial no definen hoy. */
export function buildTemporalContext(tz: string, now = new Date()): string {
  const today = utcToLocalParts(now, tz).ymd;
  const nextDay = new Date(`${today}T12:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const tomorrow = nextDay.toISOString().slice(0, 10);
  const readable = now.toLocaleDateString("es-CO", {
    timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
  return `CONTEXTO TEMPORAL ACTUAL: zona horaria ${tz}. Hoy es ${readable} (${today}). Mañana es ${tomorrow}. Hora actual UTC: ${now.toISOString()}.
Usa esta fecha como referencia para hoy, mañana y días de la semana, aunque el historial contenga otras fechas. No uses fechas de ejemplos como referencia. Nunca ofrezcas ni agendes horarios que ya pasaron. Si una fecha sin año ya pasó, pide aclaración al cliente.`;
}

export function bookingDateError(date: string, tz: string, now = new Date()): string | null {
  const parsed = new Date(`${date}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    return "Fecha inválida. Usa una fecha real en formato YYYY-MM-DD.";
  }
  const today = utcToLocalParts(now, tz).ymd;
  return date < today ? `Esa fecha ya pasó. Hoy es ${today} (${tz}); consulta una fecha desde hoy.` : null;
}

export function bookingStartError(startAt: string, now = new Date()): string | null {
  if (!/(?:Z|[+-]\d{2}:\d{2})$/.test(startAt) || !Number.isFinite(Date.parse(startAt))) {
    return "Horario inválido. Consulta disponibilidad y usa el ISO exacto del horario elegido.";
  }
  return Date.parse(startAt) <= now.getTime()
    ? "Ese horario ya pasó. Consulta disponibilidad nuevamente y elige un horario futuro."
    : null;
}

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** Corrige el día escrito por la IA usando únicamente fechas de slots reales. */
export function correctReplyWeekdays(reply: string, slotIsos: string[], tz: string): string {
  const known = new Map<string, Set<string>>();
  for (const iso of slotIsos) {
    const instant = new Date(iso);
    if (!Number.isFinite(instant.getTime())) continue;
    const ymd = utcToLocalParts(instant, tz).ymd;
    const key = ymd.slice(5);
    if (!known.has(key)) known.set(key, new Set());
    known.get(key)!.add(ymd);
  }
  const datePhrase = /\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)([\s*,]*)(\d{1,2})([\s*]+(?:de[\s*]+)?)(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)(?:([\s*]+de[\s*]+)(\d{4}))?/gi;
  return reply.replace(datePhrase, (original, _weekday, separator, day, connector, month, yearConnector, year) => {
    const monthNumber = MONTHS.indexOf(month.toLowerCase()) + 1;
    const key = `${String(monthNumber).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dates = known.get(key);
    if (!dates) return original;
    const ymd = year ? `${year}-${key}` : dates.size === 1 ? [...dates][0]! : null;
    if (!ymd || !dates.has(ymd)) return original;
    const weekday = new Date(`${ymd}T12:00:00Z`).toLocaleDateString("es-CO", { timeZone: tz, weekday: "long" });
    return `${weekday}${separator}${day}${connector}${month}${year ? `${yearConnector}${year}` : ""}`;
  });
}
