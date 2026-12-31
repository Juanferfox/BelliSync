import { z } from "zod";

export const serviceSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  durationMinutes: z.coerce.number().int().min(5).max(1440),
  priceCents: z.coerce.number().int().min(0),
  costCents: z.coerce.number().int().min(0).default(0),
  color: z.string().max(7).optional().nullable(),
  bufferBeforeMinutes: z.coerce.number().int().min(0).max(120).default(0),
  bufferAfterMinutes: z.coerce.number().int().min(0).max(120).default(0),
  commissionPercent: z.coerce.number().int().min(0).max(100).default(0),
  sessions: z.coerce.number().int().min(1).max(500).default(1),
  resourceIds: z.array(z.string().uuid()).optional().default([]),
  isActive: z.boolean().default(true),
});
