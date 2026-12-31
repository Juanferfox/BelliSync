import "server-only";
import { db, staff, locations } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { createBookingCore } from "@/lib/booking/create-core";

import { bookingStartError } from "../clock";

export interface CreateBookingToolInput {
  tenantId: string;
  serviceId: string;
  staffId: string;
  startAt: string; // ISO UTC
  clientId: string;
  locationId?: string; // del slot elegido (check_availability)
  notes?: string;
}

export async function createBookingTool(
  input: CreateBookingToolInput,
): Promise<{ bookingId: string; confirmation: string } | { error: string }> {
  const { tenantId, serviceId, staffId, startAt, clientId, notes } = input;
  const startError = bookingStartError(startAt);
  if (startError) return { error: startError };

  const [member] = await db
    .select({ locationId: staff.locationId, name: staff.name })
    .from(staff)
    .where(and(eq(staff.id, staffId), eq(staff.tenantId, tenantId), isNull(staff.deletedAt)));

  if (!member) {
    return { error: "Profesional no encontrado." };
  }

  // Prioridad de sede: la del slot (input) → la del staff → primera sede activa.
  let locationId = input.locationId || member.locationId;
  if (!locationId) {
    const [loc] = await db
      .select({ id: locations.id })
      .from(locations)
      .where(and(eq(locations.tenantId, tenantId), eq(locations.isActive, true)))
      .limit(1);
    if (!loc) return { error: "El negocio no tiene una sede configurada." };
    locationId = loc.id;
  }

  const result = await createBookingCore({
    tenantId,
    clientId,
    staffId,
    locationId,
    startAt,
    serviceIds: [serviceId],
    notes,
  });

  if ("error" in result) return result;

  return {
    bookingId: result.bookingId,
    confirmation: `Cita confirmada ✅ (ID: ${result.bookingId.slice(0, 8)}…). Se enviarán recordatorios 24h y 2h antes.`,
  };
}

export const createBookingToolDef = {
  name: "create_booking" as const,
  description:
    "Crea la cita en BelliSync. SOLO llamar después de que el cliente haya confirmado explícitamente con 'sí' o equivalente. Requiere serviceId, staffId, startAt (ISO UTC) y clientId (de find_or_create_client).",
  input_schema: {
    type: "object" as const,
    properties: {
      service_id:  { type: "string", description: "UUID del servicio" },
      staff_id:    { type: "string", description: "UUID del profesional (del slot elegido)" },
      start_at:    { type: "string", description: "Fecha/hora en ISO UTC (el iso del slot elegido)" },
      client_id:   { type: "string", description: "UUID del cliente (de find_or_create_client)" },
      location_id: { type: "string", description: "UUID de la sede (del slot elegido en check_availability)" },
      notes:       { type: "string", description: "Observaciones opcionales" },
    },
    required: ["service_id", "staff_id", "start_at", "client_id"],
  },
};
