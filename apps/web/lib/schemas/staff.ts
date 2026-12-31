import { z } from "zod";

export const staffSchema = z.object({
  name: z.string().min(1, "Name is required").max(255),
  email: z.string().email().optional().nullable(),
  phone: z.string().max(50).optional().nullable(),
  color: z.string().max(7).optional().nullable(),
  locationId: z.string().uuid().optional().nullable(),
  serviceIds: z.array(z.string().uuid()).optional().default([]),
  isActive: z.boolean().default(true),
});
