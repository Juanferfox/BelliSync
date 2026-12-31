import "server-only";
import { db, staff, staffServices, services, locations } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { getAvailableSlots } from "@/lib/booking/availability";
import { DEFAULT_BUSINESS_TZ, getLocationTimezone } from "@/lib/booking/timezone";

import { bookingDateError } from "../clock";

export interface AvailableSlot {
  staffId: string;
  staffName: string;
  locationId: string;
  startIso: string;
  startFormatted: string; // "lun 9 jun, 10:00 a.m."
}

function formatSlot(isoUtc: string, tz: string): string {
  return new Date(isoUtc).toLocaleString("es-CO", {
    timeZone: tz,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export async function checkAvailability(params: {
  tenantId: string;
  serviceId: string;
  date: string; // "YYYY-MM-DD"
  staffId?: string;
  locationId?: string;
  tz?: string;
  preferredTime?: string; // "HH:MM" hora local — filtra slots cercanos a esa hora
  period?: "morning" | "afternoon"; // franja del día — filtra mañana (<12h) o tarde (>=12h)
}): Promise<AvailableSlot[] | { error: string }> {
  const { tenantId, serviceId, date, staffId, locationId, tz = DEFAULT_BUSINESS_TZ, preferredTime, period } = params;

  const dateError = bookingDateError(date, tz);
  if (dateError) return { error: dateError };

  // Validate service_id is a real UUID (Claude a veces inventa un slug del nombre)
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(serviceId)) {
    return { error: "service_id inválido. Llama primero a list_services y usa el [service_id:...] exacto que devuelve." };
  }

  // Get service duration
  const [svc] = await db
    .select({ durationMinutes: services.durationMinutes, name: services.name })
    .from(services)
    .where(and(eq(services.id, serviceId), eq(services.tenantId, tenantId)));

  if (!svc) return { error: "Servicio no encontrado." };

  // Get staff that can perform this service
  let staffRows: { id: string; name: string; locationId: string | null }[];

  if (staffId) {
    const row = await db
      .select({ id: staff.id, name: staff.name, locationId: staff.locationId })
      .from(staff)
      .where(and(eq(staff.id, staffId), eq(staff.tenantId, tenantId), isNull(staff.deletedAt)));
    staffRows = row;
  } else {
    // All active staff that have this service assigned (optionally filtered by sede)
    const conds = [
      eq(staff.tenantId, tenantId),
      eq(staff.isActive, true),
      isNull(staff.deletedAt),
      eq(staffServices.serviceId, serviceId),
    ];
    if (locationId) conds.push(eq(staff.locationId, locationId));

    staffRows = await db
      .select({ id: staff.id, name: staff.name, locationId: staff.locationId })
      .from(staff)
      .innerJoin(staffServices, eq(staffServices.staffId, staff.id))
      .where(and(...conds));
  }

  if (staffRows.length === 0) {
    return { error: locationId
      ? "No hay profesionales para este servicio en esa sede."
      : "No hay profesionales disponibles para este servicio." };
  }

  // Slot interno con la hora local (en la tz de su sede) para filtrar por franja.
  const allSlots: (AvailableSlot & { localHour: number })[] = [];
  const tzCache = new Map<string, string>(); // locationId → tz

  for (const member of staffRows) {
    // Zona horaria de la sede del profesional (o la pasada/explícita, o default).
    const locKey = locationId ?? member.locationId ?? "";
    let memberTz = tz ?? DEFAULT_BUSINESS_TZ;
    if (locKey) {
      if (!tzCache.has(locKey)) tzCache.set(locKey, await getLocationTimezone(locKey));
      memberTz = tzCache.get(locKey)!;
    }

    const slots = await getAvailableSlots(
      tenantId,
      serviceId,
      member.id,
      date,
      svc.durationMinutes,
      memberTz,
    );

    for (const iso of slots) {
      if (Date.parse(iso) <= Date.now()) continue;
      const localHour = Number(
        new Date(iso).toLocaleString("en-US", { timeZone: memberTz, hour12: false, hour: "2-digit" }),
      );
      allSlots.push({
        staffId: member.id,
        staffName: member.name,
        locationId: member.locationId ?? "",
        startIso: iso,
        startFormatted: formatSlot(iso, memberTz),
        localHour,
      });
    }
  }

  allSlots.sort((a, b) => a.startIso.localeCompare(b.startIso));

  // Quita el campo interno localHour antes de devolver al modelo.
  const strip = (rows: (AvailableSlot & { localHour: number })[]): AvailableSlot[] =>
    rows.map(({ localHour: _omit, ...rest }) => rest);

  // ── Filtro por franja (mañana / tarde) ──────────────────────────────────
  // Mañana = hora local < 12; tarde = hora local >= 12. Devuelve TODOS los
  // slots de la franja elegida (cap 10) en vez de mezclar todo el día.
  if (period === "morning" || period === "afternoon") {
    const inPeriod = allSlots.filter((s) =>
      period === "morning" ? s.localHour < 12 : s.localHour >= 12,
    );
    return strip(inPeriod.slice(0, 10));
  }

  // Si hay hora preferida, devuelve los 6 slots más cercanos a ella.
  // Esto evita que el bot diga "no hay disponibilidad a las 5pm" porque
  // sólo vio los primeros 6 slots del día (9:00–11:30).
  if (preferredTime && /^\d{1,2}:\d{2}$/.test(preferredTime)) {
    const [prefH, prefM] = preferredTime.split(":").map(Number) as [number, number];
    const prefMins = prefH * 60 + prefM;

    allSlots.sort((a, b) => {
      const localA = new Date(a.startIso).toLocaleTimeString("en-US", { timeZone: tz, hour12: false, hour: "2-digit", minute: "2-digit" });
      const localB = new Date(b.startIso).toLocaleTimeString("en-US", { timeZone: tz, hour12: false, hour: "2-digit", minute: "2-digit" });
      const [hA, mA] = localA.split(":").map(Number) as [number, number];
      const [hB, mB] = localB.split(":").map(Number) as [number, number];
      return Math.abs(hA * 60 + mA - prefMins) - Math.abs(hB * 60 + mB - prefMins);
    });

    // Devuelve los 6 más cercanos, reordenados cronológicamente
    const nearest = allSlots.slice(0, 6);
    nearest.sort((a, b) => a.startIso.localeCompare(b.startIso));
    return strip(nearest);
  }

  return strip(allSlots.slice(0, 6));
}

export const checkAvailabilityTool = {
  name: "check_availability" as const,
  description:
    "Consulta los horarios disponibles para un servicio en una fecha específica. Devuelve hasta 6 opciones con nombre del profesional y hora. Llámalo cuando el cliente pregunte por disponibilidad o quiera agendar. IMPORTANTE: el campo date DEBE ser formato YYYY-MM-DD (calcula hoy y mañana usando exclusivamente el CONTEXTO TEMPORAL ACTUAL del sistema).",
  input_schema: {
    type: "object" as const,
    properties: {
      service_id: {
        type: "string",
        description: "UUID del servicio (obtenido de list_services)",
      },
      date: {
        type: "string",
        description: "Fecha EXACTA en formato YYYY-MM-DD. Nunca pases palabras como 'mañana' o 'hoy' — conviértelas primero al formato numérico.",
      },
      staff_id: {
        type: "string",
        description: "UUID del profesional (opcional). Si se omite, busca en todos los disponibles.",
      },
      location_id: {
        type: "string",
        description: "UUID de la sede (de list_locations). Pásalo cuando el negocio tenga más de una sede y el cliente ya eligió una.",
      },
      preferred_time: {
        type: "string",
        description: "Hora preferida en formato HH:MM 24h (ej: '17:00'). Úsalo SOLO cuando el cliente mencione una hora específica. Devuelve los 6 slots más cercanos a esa hora.",
      },
      period: {
        type: "string",
        enum: ["morning", "afternoon"],
        description: "Franja del día: 'morning' (mañana, antes de las 12) o 'afternoon' (tarde, desde las 12). Pásalo cuando el cliente diga si prefiere mañana o tarde. Devuelve TODOS los horarios de esa franja.",
      },
    },
    required: ["service_id", "date"],
  },
};
