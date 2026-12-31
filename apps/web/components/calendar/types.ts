/**
 * Tipos compartidos de la Agenda 2.0.
 * Todo lo que viaja del server component (page.tsx) a los client components
 * es serializable (strings/números) — las conversiones de timezone se hacen
 * en el servidor con la TZ de la sede.
 */

export interface AgendaBooking {
  id: string;
  staffId: string;
  staffName: string;
  status: string;
  clientId: string | null;
  clientName: string | null;
  clientPhone: string | null;
  clientEmail: string | null;
  services: string[];
  notes: string | null;
  /** Instantes UTC (ISO) — fuente de verdad para acciones (mover, etc.). */
  startIso: string;
  endIso: string;
  /** Día y minutos locales en la TZ de la sede — para posicionar en la grilla. */
  dayYmd: string;
  startMin: number;
  endMin: number;
}

/** Ventana disponible (minutos desde medianoche local) de un profesional. */
export interface AvailabilityWindow {
  start: number;
  end: number;
}

/** Bloqueo (time off) ya convertido a minutos locales de un día concreto. */
export interface AgendaTimeOff {
  id: string;
  staffId: string;
  dayYmd: string;
  startMin: number;
  endMin: number;
  reason: string | null;
}

export interface AgendaStaff {
  id: string;
  name: string;
}

export interface AgendaLocation {
  id: string;
  name: string;
}

/** Días (YYYY-MM-DD) visibles y su disponibilidad por staff. */
export type AvailabilityByStaffDay = Record<
  string, // staffId
  Record<string, AvailabilityWindow[]> // dayYmd -> ventanas
>;

export interface AgendaFilters {
  date: string; // YYYY-MM-DD (en TZ de la sede)
  view: "day" | "week" | "list";
  locationId: string;
  staffId: string | null; // null = todos
  status: "active" | "all" | string;
}

export interface AgendaLabels {
  [key: string]: string;
}
