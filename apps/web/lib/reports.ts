import "server-only";
import { DEFAULT_BUSINESS_TZ, localToUtc } from "@/lib/booking/timezone";
import { addDaysYmd, utcToLocalParts } from "@/lib/date-utils";
import { formatMoney } from "@/lib/money";

const YMD = /^\d{4}-\d{2}-\d{2}$/;

export interface ReportRange {
  fromYmd: string;
  toYmd: string;
  /** Inicio del día `from` (instante UTC) en TZ del negocio. */
  fromUtc: Date;
  /** FIN del día `to` (exclusivo): inicio del día siguiente. */
  toUtc: Date;
}

/**
 * Rango de fechas de un reporte a partir de ?from&to. Default: mes corrido
 * (del 1.º del mes actual a hoy) en la zona horaria del negocio.
 */
export function parseReportRange(sp: { from?: string; to?: string }): ReportRange {
  const todayYmd = utcToLocalParts(new Date(), DEFAULT_BUSINESS_TZ).ymd;
  const monthStart = `${todayYmd.slice(0, 8)}01`;

  const fromYmd = YMD.test(sp.from ?? "") ? sp.from! : monthStart;
  const toYmd = YMD.test(sp.to ?? "") ? sp.to! : todayYmd;

  return {
    fromYmd,
    toYmd,
    fromUtc: localToUtc(fromYmd, "00:00", DEFAULT_BUSINESS_TZ),
    toUtc: localToUtc(addDaysYmd(toYmd, 1), "00:00", DEFAULT_BUSINESS_TZ),
  };
}

const YM = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface MonthRange {
  /** Mes seleccionado, "YYYY-MM". */
  ym: string;
  /** Etiqueta legible, p. ej. "agosto de 2026". */
  label: string;
  /** Inicio del mes (instante UTC) en TZ del negocio. */
  fromUtc: Date;
  /** Inicio del mes siguiente (exclusivo). */
  toUtc: Date;
  prevYm: string;
  nextYm: string;
  /** true si `ym` es el mes en curso (para deshabilitar "siguiente"). */
  isCurrent: boolean;
}

/** Suma `delta` meses a un "YYYY-MM" (aritmética pura de calendario). */
function shiftYm(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number) as [number, number];
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/**
 * Rango de un mes a partir de ?month=YYYY-MM. Default: mes en curso en la zona
 * horaria del negocio. Usado por el P&L para navegar meses anteriores.
 */
export function parseMonthRange(month?: string): MonthRange {
  const currentYm = utcToLocalParts(new Date(), DEFAULT_BUSINESS_TZ).ymd.slice(0, 7);
  const ym = YM.test(month ?? "") ? month! : currentYm;
  const nextYm = shiftYm(ym, 1);

  return {
    ym,
    label: new Date(`${ym}-01T12:00:00.000Z`).toLocaleDateString("es-CO", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }),
    fromUtc: localToUtc(`${ym}-01`, "00:00", DEFAULT_BUSINESS_TZ),
    toUtc: localToUtc(`${nextYm}-01`, "00:00", DEFAULT_BUSINESS_TZ),
    prevYm: shiftYm(ym, -1),
    nextYm,
    isCurrent: ym === currentYm,
  };
}

// Los montos se guardan en pesos enteros (unidad mínima de COP). Antes este
// helper dividía entre 100, mostrando los totales 100× más pequeños. Ahora
// delega en la capa única de dinero. Para multi-moneda, usa
// `formatMoney(amount, currency)` con la moneda del tenant.
export const COP = (amount: number) => formatMoney(amount, "COP");

export const fmtDateTime = (d: Date) =>
  d.toLocaleString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: DEFAULT_BUSINESS_TZ,
  });

export const fmtDate = (d: Date) =>
  d.toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: DEFAULT_BUSINESS_TZ,
  });

export const BOOKING_STATUS_LABEL: Record<string, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  in_progress: "En progreso",
  completed: "Completada",
  cancelled: "Cancelada",
  no_show: "No asistió",
};
