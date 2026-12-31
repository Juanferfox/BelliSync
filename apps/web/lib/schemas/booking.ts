import { z } from "zod";

export const createBookingSchema = z.object({
  clientId: z.string().uuid().optional().nullable(),
  packageSessionId: z.string().uuid().optional().nullable(),
  staffId: z.string().uuid(),
  locationId: z.string().uuid(),
  startAt: z.string().datetime(),
  serviceIds: z.array(z.string().uuid()).min(1),
  notes: z.string().max(2000).optional().nullable(),
}).refine((data) => !data.packageSessionId || !!data.clientId, {
  path: ["clientId"], message: "Selecciona el cliente del paquete",
});
