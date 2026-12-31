import { z } from "zod";

export const locationSchema = z.object({
  name: z.string().min(1, "Name is required").max(255),
  address: z.string().max(1000).optional().nullable(),
  city: z.string().max(255).optional().nullable(),
  phone: z.string().max(50).optional().nullable(),
  timezone: z.string().max(64).optional().nullable(),
  isActive: z.boolean().default(true),
});
