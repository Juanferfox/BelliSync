import "server-only";
import { db, staff, staffServices } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";

export interface StaffOption {
  id: string;
  name: string;
}

export async function listStaffForService(params: {
  tenantId: string;
  serviceId: string;
  locationId?: string;
}): Promise<StaffOption[]> {
  const { tenantId, serviceId, locationId } = params;

  const conds = [
    eq(staff.tenantId, tenantId),
    eq(staff.isActive, true),
    isNull(staff.deletedAt),
    eq(staffServices.serviceId, serviceId),
  ];
  if (locationId) conds.push(eq(staff.locationId, locationId));

  return db
    .select({ id: staff.id, name: staff.name })
    .from(staff)
    .innerJoin(staffServices, eq(staffServices.staffId, staff.id))
    .where(and(...conds))
    .orderBy(staff.name);
}

export const listStaffForServiceTool = {
  name: "list_staff_for_service" as const,
  description:
    "Lista los especialistas disponibles para un servicio (y sede si aplica). Llámalo después de que el cliente elija el servicio y antes de preguntar la fecha, para que pueda elegir con quién quiere atenderse. Si solo hay un especialista, úsalo sin preguntar.",
  input_schema: {
    type: "object" as const,
    properties: {
      service_id: {
        type: "string",
        description: "UUID del servicio elegido (de list_services)",
      },
      location_id: {
        type: "string",
        description: "UUID de la sede (de list_locations), si ya fue elegida.",
      },
    },
    required: ["service_id"],
  },
};
