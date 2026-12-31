import { z } from "zod";

export const packageItemSchema = z.object({
  serviceId: z.string().uuid().nullable().optional(),
  productId: z.string().uuid().nullable().optional(),
  sessions: z.coerce.number().int().min(1).max(500).default(1),
});

export const servicePackageSchema = z.object({
  name: z.string().min(1, "El nombre es requerido").max(255),
  description: z.string().max(2000).nullable().optional(),
  priceCents: z.coerce.number().int().min(0),
  originalPriceCents: z.coerce.number().int().min(0).nullable().optional(),
  isPromotion: z.coerce.boolean().default(false),
  promoLabel: z.string().max(100).nullable().optional(),
  promoStart: z.string().nullable().optional(), // ISO date string
  promoEnd: z.string().nullable().optional(),   // ISO date string
  isActive: z.coerce.boolean().default(true),
  items: z.array(packageItemSchema).min(1, "Agrega al menos un ítem"),
});

export const assignPackageSchema = z.object({
  clientId: z.string().uuid(),
  packageId: z.string().uuid(),
  paidCents: z.coerce.number().int().min(0),
  purchasedAt: z.string().nullable().optional(), // YYYY-MM-DD (default: hoy)
  expiresAt: z.string().nullable().optional(),
});

/** Edición de un paquete ya asignado a un cliente. Todos los campos opcionales. */
export const updateClientPackageSchema = z.object({
  paidCents: z.coerce.number().int().min(0).optional(),
  purchasedAt: z.string().min(1).optional(), // YYYY-MM-DD
  expiresAt: z.string().nullable().optional(), // "" o null = sin vencimiento
  status: z.enum(["active", "completed", "cancelled", "paused"]).optional(),
});

export type ServicePackageInput = z.infer<typeof servicePackageSchema>;
export type AssignPackageInput = z.infer<typeof assignPackageSchema>;
export type UpdateClientPackageInput = z.infer<typeof updateClientPackageSchema>;
