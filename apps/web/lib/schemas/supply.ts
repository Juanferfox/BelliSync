import { z } from "zod";

/**
 * Insumo: las cantidades (stock, mínimo, consumo) viajan SIEMPRE en la unidad
 * base (ml/g/unidad). La conversión envases→unidad se hace en el cliente.
 */
export const supplySchema = z.object({
  name: z.string().min(1).max(255),
  unit: z.enum(["ml", "g", "unidad"]),
  containerLabel: z.string().max(60).optional().nullable(),
  containerSize: z.coerce.number().positive().max(1_000_000).optional().nullable(),
  stockQty: z.coerce.number().min(0).max(100_000_000).default(0),
  minStock: z.coerce.number().min(0).max(100_000_000).default(0),
  costCents: z.coerce.number().int().min(0).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const supplyMovementSchema = z.object({
  supplyId: z.string().uuid(),
  type: z.enum(["purchase", "adjustment"]),
  /** Delta firmado en unidad base (+entra / −sale). */
  delta: z.coerce.number().refine((v) => v !== 0, "La cantidad no puede ser 0"),
  note: z.string().max(500).optional().nullable(),
});

export const serviceSupplyLinkSchema = z.object({
  serviceId: z.string().uuid(),
  supplyId: z.string().uuid(),
  qtyPerService: z.coerce.number().positive().max(1_000_000),
});

/**
 * Gasto manual de insumo: salida de stock con trazabilidad de a qué
 * servicio/cliente se aplicó. `qtyBase` viaja en unidad base (la conversión
 * envases→unidad se hace en el cliente, igual que el alta de insumo).
 */
export const supplyConsumptionSchema = z.object({
  supplyId: z.string().uuid(),
  serviceId: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
  qtyBase: z.coerce.number().positive().max(100_000_000),
  /** Fecha del gasto (YYYY-MM-DD). Permite registrar consumos pasados. */
  consumedAt: z.string().optional().nullable(),
  note: z.string().max(500).optional().nullable(),
});

/**
 * Gasto manual de VARIOS insumos de una sola vez. Servicio, cliente, fecha y
 * nota son comunes a todo el lote — lo normal es que una misma aplicación
 * gaste varios insumos —; lo que cambia por línea es el insumo y su cantidad.
 */
export const supplyConsumptionBatchSchema = z.object({
  lines: z
    .array(
      z.object({
        supplyId: z.string().uuid(),
        qtyBase: z.coerce.number().positive().max(100_000_000),
      }),
    )
    .min(1)
    .max(50)
    // Un mismo insumo dos veces en el lote sería ambiguo al descontar.
    .refine(
      (lines) => new Set(lines.map((l) => l.supplyId)).size === lines.length,
      { message: "Hay insumos repetidos en el lote" },
    ),
  serviceId: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
  consumedAt: z.string().optional().nullable(),
  note: z.string().max(500).optional().nullable(),
});
