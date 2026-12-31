import "server-only";
import { db, locations } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";

export interface LocationInfo {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
}

export async function listActiveLocations(tenantId: string): Promise<LocationInfo[]> {
  const rows = await db
    .select({
      id: locations.id,
      name: locations.name,
      address: locations.address,
      city: locations.city,
    })
    .from(locations)
    .where(and(eq(locations.tenantId, tenantId), eq(locations.isActive, true)));

  return rows;
}

export const listLocationsTool = {
  name: "list_locations" as const,
  description:
    "Obtiene las sedes activas del negocio. Llámalo al inicio del agendamiento: si hay más de una sede, debes preguntar al cliente en cuál desea el servicio antes de consultar disponibilidad. Si solo hay una, úsala sin preguntar.",
  input_schema: {
    type: "object" as const,
    properties: {},
    required: [],
  },
};
