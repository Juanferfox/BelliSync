"use server";

import { revalidatePath } from "next/cache";
import { db, supplies, serviceSupplies, supplyMovements, services, clients } from "@vitalsync/db";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import {
  supplySchema,
  supplyMovementSchema,
  serviceSupplyLinkSchema,
  supplyConsumptionBatchSchema,
} from "@/lib/schemas/supply";
import { lineCostCents, unitCostCents } from "@/lib/supplies-format";

async function requireAdmin() {
  const member = await requireActiveMembership();
  if (!member) return null;
  if (!["owner", "admin"].includes(member.role)) return null;
  return member;
}

export async function createSupply(formData: FormData) {
  const ctx = await requireAdmin();
  if (!ctx) return { error: "No autorizado" };

  const parsed = supplySchema.safeParse({
    name: formData.get("name"),
    unit: formData.get("unit"),
    containerLabel: formData.get("containerLabel") || null,
    containerSize: formData.get("containerSize") || null,
    stockQty: formData.get("stockQty") || 0,
    minStock: formData.get("minStock") || 0,
    costCents: formData.get("costCents") || null,
  });
  if (!parsed.success) return { error: "Datos inválidos" };
  const d = parsed.data;

  const [row] = await db
    .insert(supplies)
    .values({
      tenantId: ctx.tenantId,
      name: d.name,
      unit: d.unit,
      containerLabel: d.containerLabel,
      containerSize: d.containerSize != null ? String(d.containerSize) : null,
      stockQty: String(d.stockQty),
      minStock: String(d.minStock),
      costCents: d.costCents ?? null,
    })
    .returning({ id: supplies.id });

  // Stock inicial queda en el kardex para trazabilidad.
  if (row && d.stockQty > 0) {
    await db.insert(supplyMovements).values({
      tenantId: ctx.tenantId,
      supplyId: row.id,
      type: "adjustment",
      delta: String(d.stockQty),
      note: "Stock inicial",
    });
  }

  revalidatePath("/settings/supplies");
  return { success: true };
}

export async function updateSupply(id: string, formData: FormData) {
  const ctx = await requireAdmin();
  if (!ctx) return { error: "No autorizado" };

  const parsed = supplySchema
    .omit({ stockQty: true }) // el stock solo cambia por movimientos
    .safeParse({
      name: formData.get("name"),
      unit: formData.get("unit"),
      containerLabel: formData.get("containerLabel") || null,
      containerSize: formData.get("containerSize") || null,
      minStock: formData.get("minStock") || 0,
      costCents: formData.get("costCents") || null,
      isActive: formData.get("isActive") !== "false",
    });
  if (!parsed.success) return { error: "Datos inválidos" };
  const d = parsed.data;

  await db
    .update(supplies)
    .set({
      name: d.name,
      unit: d.unit,
      containerLabel: d.containerLabel,
      containerSize: d.containerSize != null ? String(d.containerSize) : null,
      minStock: String(d.minStock),
      costCents: d.costCents ?? null,
      isActive: d.isActive,
    })
    .where(and(eq(supplies.id, id), eq(supplies.tenantId, ctx.tenantId)));

  await backfillMovementCosts(id, ctx.tenantId);
  await resetLowStockFlagIfRecovered(id, ctx.tenantId);

  revalidatePath("/settings/supplies");
  revalidatePath("/reports/supplies");
  return { success: true };
}

/**
 * Rellena el costo de los movimientos que quedaron SIN precio.
 *
 * El costo se congela al momento del consumo, así que un insumo dado de alta
 * sin precio deja su kardex en null para siempre: el dueño carga el precio
 * semanas después y el gasto de todo lo ya consumido sigue apareciendo en
 * cero. Null significa "no se sabe", no "fue gratis", así que estrenar el
 * precio sobre esas filas es mejor dato que dejarlas vacías.
 *
 * Solo toca filas con `unit_cost_cents IS NULL`: las que ya tienen un costo
 * congelado NO se reescriben — ahí sí cambiaría un mes cerrado.
 */
async function backfillMovementCosts(supplyId: string, tenantId: string) {
  const supply = await db.query.supplies.findFirst({
    where: and(eq(supplies.id, supplyId), eq(supplies.tenantId, tenantId)),
    columns: { costCents: true, containerSize: true },
  });
  const unitCost = unitCostCents(
    supply?.costCents,
    supply?.containerSize ? Number(supply.containerSize) : null,
  );
  if (unitCost == null) return;

  await db
    .update(supplyMovements)
    .set({
      unitCostCents: String(unitCost),
      totalCostCents: sql`round(abs(${supplyMovements.delta}) * ${String(unitCost)})::int`,
    })
    .where(
      and(
        eq(supplyMovements.supplyId, supplyId),
        eq(supplyMovements.tenantId, tenantId),
        isNull(supplyMovements.unitCostCents),
      ),
    );
}

export async function deleteSupply(id: string) {
  const ctx = await requireAdmin();
  if (!ctx) return { error: "No autorizado" };

  await db
    .delete(supplies)
    .where(and(eq(supplies.id, id), eq(supplies.tenantId, ctx.tenantId)));

  revalidatePath("/settings/supplies");
  return { success: true };
}

/** Compra o ajuste manual de stock. `delta` viene en unidad base, firmado. */
export async function registerSupplyMovement(input: {
  supplyId: string;
  type: "purchase" | "adjustment";
  delta: number;
  note?: string | null;
}) {
  const ctx = await requireAdmin();
  if (!ctx) return { error: "No autorizado" };

  const parsed = supplyMovementSchema.safeParse(input);
  if (!parsed.success) return { error: "Datos inválidos" };
  const d = parsed.data;

  const supply = await db.query.supplies.findFirst({
    where: and(eq(supplies.id, d.supplyId), eq(supplies.tenantId, ctx.tenantId)),
    columns: { id: true, stockQty: true },
  });
  if (!supply) return { error: "Insumo no encontrado" };

  if (Number(supply.stockQty) + d.delta < 0) {
    return { error: "El movimiento dejaría el stock en negativo" };
  }

  await db
    .update(supplies)
    .set({ stockQty: sql`${supplies.stockQty} + ${String(d.delta)}` })
    .where(and(eq(supplies.id, d.supplyId), eq(supplies.tenantId, ctx.tenantId)));

  await db.insert(supplyMovements).values({
    tenantId: ctx.tenantId,
    supplyId: d.supplyId,
    type: d.type,
    delta: String(d.delta),
    note: d.note ?? null,
  });

  await resetLowStockFlagIfRecovered(d.supplyId, ctx.tenantId);

  // Una salida manual también puede cruzar el mínimo → misma alerta por email.
  if (d.delta < 0) {
    const { notifyLowStock } = await import("@/lib/supplies-consumption");
    notifyLowStock(ctx.tenantId, [d.supplyId]).catch((err) =>
      console.error("[supplies] low stock notify failed:", err),
    );
  }

  revalidatePath("/settings/supplies");
  return { success: true };
}

/**
 * Gasto manual de uno o varios insumos a la vez. Servicio, cliente, fecha y
 * nota son comunes al lote; cada línea aporta insumo + cantidad (en unidad
 * base, la conversión desde envases se hace en el cliente).
 *
 * Todo el lote entra en una transacción: o se registran todos los insumos o
 * ninguno. Un descuento a medias dejaría el kardex mintiendo.
 */
export async function registerSupplyConsumption(input: {
  lines: { supplyId: string; qtyBase: number }[];
  serviceId?: string | null;
  clientId?: string | null;
  consumedAt?: string | null;
  note?: string | null;
}) {
  const ctx = await requireAdmin();
  if (!ctx) return { error: "No autorizado" };

  const parsed = supplyConsumptionBatchSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const d = parsed.data;

  // Fecha del gasto: por defecto ahora; si viene una fecha (gasto pasado) se
  // usa el mediodía UTC de ese día para evitar saltos por zona horaria.
  let consumedAt: Date | undefined;
  if (d.consumedAt) {
    const parsedDate = new Date(`${d.consumedAt}T12:00:00.000Z`);
    if (Number.isNaN(parsedDate.getTime())) return { error: "Fecha inválida" };
    consumedAt = parsedDate;
  }

  // Todos los insumos del lote deben existir y ser de este tenant. De paso se
  // trae su costo para congelarlo en el movimiento.
  const supplyIds = d.lines.map((l) => l.supplyId);
  const found = await db
    .select({
      id: supplies.id,
      costCents: supplies.costCents,
      containerSize: supplies.containerSize,
    })
    .from(supplies)
    .where(and(inArray(supplies.id, supplyIds), eq(supplies.tenantId, ctx.tenantId)));
  if (found.length !== supplyIds.length) return { error: "Insumo no encontrado" };

  const unitCostById = new Map(
    found.map((s) => [
      s.id,
      unitCostCents(s.costCents, s.containerSize ? Number(s.containerSize) : null),
    ]),
  );

  // Validar pertenencia de servicio/cliente al tenant (si vienen).
  if (d.serviceId) {
    const svc = await db.query.services.findFirst({
      where: and(eq(services.id, d.serviceId), eq(services.tenantId, ctx.tenantId)),
      columns: { id: true },
    });
    if (!svc) return { error: "Servicio no encontrado" };
  }
  if (d.clientId) {
    const c = await db.query.clients.findFirst({
      where: and(eq(clients.id, d.clientId), eq(clients.tenantId, ctx.tenantId)),
      columns: { id: true },
    });
    if (!c) return { error: "Cliente no encontrado" };
  }

  await db.transaction(async (tx) => {
    for (const line of d.lines) {
      await tx
        .update(supplies)
        .set({ stockQty: sql`${supplies.stockQty} - ${String(line.qtyBase)}` })
        .where(and(eq(supplies.id, line.supplyId), eq(supplies.tenantId, ctx.tenantId)));
    }

    await tx.insert(supplyMovements).values(
      d.lines.map((line) => ({
        tenantId: ctx.tenantId,
        supplyId: line.supplyId,
        type: "consumption" as const,
        delta: String(-line.qtyBase),
        unitCostCents:
          unitCostById.get(line.supplyId) != null
            ? String(unitCostById.get(line.supplyId))
            : null,
        totalCostCents: lineCostCents(line.qtyBase, unitCostById.get(line.supplyId) ?? null),
        serviceId: d.serviceId ?? null,
        clientId: d.clientId ?? null,
        refType: "manual",
        note: d.note ?? "Gasto manual de insumo",
        ...(consumedAt ? { createdAt: consumedAt } : {}),
      })),
    );
  });

  // Una salida manual puede cruzar el mínimo → alerta por email.
  const { notifyLowStock } = await import("@/lib/supplies-consumption");
  notifyLowStock(ctx.tenantId, supplyIds).catch((err) =>
    console.error("[supplies] low stock notify failed:", err),
  );

  revalidatePath("/settings/supplies");
  return { success: true };
}

/** Vincula (o actualiza) un insumo a un servicio con su consumo por cita. */
export async function linkSupplyToService(input: {
  serviceId: string;
  supplyId: string;
  qtyPerService: number;
}) {
  const ctx = await requireAdmin();
  if (!ctx) return { error: "No autorizado" };

  const parsed = serviceSupplyLinkSchema.safeParse(input);
  if (!parsed.success) return { error: "Datos inválidos" };
  const d = parsed.data;

  // Ambos deben pertenecer al tenant.
  const [svc, sup] = await Promise.all([
    db.query.services.findFirst({
      where: and(eq(services.id, d.serviceId), eq(services.tenantId, ctx.tenantId)),
      columns: { id: true },
    }),
    db.query.supplies.findFirst({
      where: and(eq(supplies.id, d.supplyId), eq(supplies.tenantId, ctx.tenantId)),
      columns: { id: true },
    }),
  ]);
  if (!svc || !sup) return { error: "Servicio o insumo no encontrado" };

  await db
    .insert(serviceSupplies)
    .values({
      tenantId: ctx.tenantId,
      serviceId: d.serviceId,
      supplyId: d.supplyId,
      qtyPerService: String(d.qtyPerService),
    })
    .onConflictDoUpdate({
      target: [serviceSupplies.serviceId, serviceSupplies.supplyId],
      set: { qtyPerService: String(d.qtyPerService) },
    });

  revalidatePath("/settings/supplies");
  return { success: true };
}

export async function unlinkSupplyFromService(serviceId: string, supplyId: string) {
  const ctx = await requireAdmin();
  if (!ctx) return { error: "No autorizado" };

  await db
    .delete(serviceSupplies)
    .where(
      and(
        eq(serviceSupplies.tenantId, ctx.tenantId),
        eq(serviceSupplies.serviceId, serviceId),
        eq(serviceSupplies.supplyId, supplyId),
      ),
    );

  revalidatePath("/settings/supplies");
  return { success: true };
}

/**
 * Si tras un movimiento/edición el stock quedó por encima del mínimo, se
 * rearma la alerta (lowStockNotifiedAt = null) para que un futuro cruce del
 * umbral vuelva a enviar el correo.
 */
async function resetLowStockFlagIfRecovered(supplyId: string, tenantId: string) {
  const row = await db.query.supplies.findFirst({
    where: and(eq(supplies.id, supplyId), eq(supplies.tenantId, tenantId)),
    columns: { stockQty: true, minStock: true, lowStockNotifiedAt: true },
  });
  if (!row || !row.lowStockNotifiedAt) return;
  if (Number(row.stockQty) > Number(row.minStock)) {
    await db
      .update(supplies)
      .set({ lowStockNotifiedAt: null })
      .where(and(eq(supplies.id, supplyId), eq(supplies.tenantId, tenantId)));
  }
}
