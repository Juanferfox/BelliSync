/** Estilos y constantes compartidas de la agenda. */

/** Color de tarjeta por estado de la cita (mismo mapa que la vista lista). */
export const STATUS_STYLES: Record<string, string> = {
  confirmed:   "bg-primary text-primary-foreground",
  pending:     "bg-yellow-500 text-white",
  in_progress: "bg-green-500 text-white",
  completed:   "bg-gray-500 text-white",
  no_show:     "bg-red-500 text-white",
  cancelled:   "bg-red-300 text-white",
};

/** Borde lateral acentuado por estado (para legibilidad en tarjetas claras). */
export const STATUS_DOT: Record<string, string> = {
  confirmed:   "bg-primary",
  pending:     "bg-yellow-500",
  in_progress: "bg-green-500",
  completed:   "bg-gray-500",
  no_show:     "bg-red-500",
  cancelled:   "bg-red-300",
};

/** Estados considerados "reserva activa" (filtro por defecto, como AgendaPro). */
export const ACTIVE_STATUSES = ["pending", "confirmed", "in_progress"] as const;

/** Geometría de la grilla. */
export const PX_PER_HOUR = 64;
export const SNAP_MINUTES = 15;
/** Rango por defecto si no hay reglas de disponibilidad configuradas. */
export const DEFAULT_GRID_START_MIN = 8 * 60;
export const DEFAULT_GRID_END_MIN = 20 * 60;

export function minutesToLabel(mins: number): string {
  const h = String(Math.floor(mins / 60)).padStart(2, "0");
  const m = String(mins % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export function minutesToPx(mins: number): number {
  return (mins / 60) * PX_PER_HOUR;
}
