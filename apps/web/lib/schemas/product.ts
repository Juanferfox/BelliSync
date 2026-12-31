import { z } from "zod";

export const productSchema = z.object({
  sku: z.string().max(100).optional().nullable(),
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional().nullable(),
  priceCents: z.coerce.number().int().min(0),
  costCents: z.coerce.number().int().min(0).default(0),
  stockQty: z.coerce.number().int().min(0).default(0),
  lowStockThreshold: z.coerce.number().int().min(0).default(5),
  active: z.boolean().default(true),
});

/** Movimiento manual del kardex de productos, siempre en unidades enteras. */
export const productMovementSchema = z
  .object({
    productId: z.string().uuid(),
    type: z.enum(["purchase", "adjustment"]),
    delta: z.coerce.number().int().refine((value) => value !== 0, {
      message: "La cantidad debe ser distinta de cero",
    }),
    note: z.string().trim().max(500).optional().nullable(),
    occurredAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.type === "purchase" && value.delta < 0) {
      ctx.addIssue({
        code: "custom",
        path: ["delta"],
        message: "Una compra debe incrementar el stock",
      });
    }
  });
