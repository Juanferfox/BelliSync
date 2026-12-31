import { z } from "zod";

export const resourceSchema = z.object({
  name: z.string().min(1).max(255),
  locationId: z.string().uuid().optional().nullable(),
  type: z.string().max(50).default("room"),
  isActive: z.boolean().default(true),
});
