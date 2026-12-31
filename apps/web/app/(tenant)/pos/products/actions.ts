"use server";

import { revalidatePath } from "next/cache";
import { db, products, stockMovements } from "@vitalsync/db";
import { and, eq, gte, sql } from "drizzle-orm";
import { productMovementSchema, productSchema } from "@/lib/schemas/product";
import { requireActiveMembership } from "@/lib/require-membership";
import { actionHasFeature } from "@/lib/require-feature";
import type { ImportResult } from "@/lib/import/types";

/** Importación masiva de productos desde Excel (plan Scale). */
export async function importProducts(
  rows: Record<string, string>[],
): Promise<ImportResult> {
  if (!(await actionHasFeature("excel_import"))) {
    return { imported: 0, skipped: rows.length, errors: [{ row: 0, message: "La importación por Excel es exclusiva del plan Scale." }] };
  }
  const member = await requireActiveMembership();
  if (!member) return { imported: 0, skipped: rows.length, errors: [{ row: 0, message: "No autorizado" }] };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) {
    return { imported: 0, skipped: rows.length, errors: [{ row: 0, message: "Solo el dueño o un administrador pueden importar." }] };
  }

  const errors: ImportResult["errors"] = [];
  const toInsert: (typeof products.$inferInsert)[] = [];

  rows.forEach((r, idx) => {
    const parsed = productSchema.safeParse({
      sku: r.sku || null,
      name: r.name,
      description: r.description || null,
      priceCents: r.priceCents || 0,
      costCents: r.costCents || 0,
      stockQty: r.stockQty || 0,
      lowStockThreshold: r.lowStockThreshold || 5,
      active: true,
    });
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      errors.push({ row: idx + 1, message: first ? `${first.path.join(".")}: ${first.message}` : "Datos inválidos" });
      return;
    }
    toInsert.push({ ...parsed.data, tenantId: ctx.tenantId });
  });

  let imported = 0;
  if (toInsert.length > 0) {
    const BATCH = 200;
    for (let i = 0; i < toInsert.length; i += BATCH) {
      const res = await db.transaction(async (tx) => {
        const inserted = await tx
          .insert(products)
          .values(toInsert.slice(i, i + BATCH))
          .returning({ id: products.id, stockQty: products.stockQty });
        const initialMovements = inserted
          .filter((product) => product.stockQty > 0)
          .map((product) => ({
            tenantId: ctx.tenantId,
            productId: product.id,
            qtyDelta: product.stockQty,
            reason: "initial",
            note: "Stock inicial por importación",
            createdBy: ctx.userId,
          }));
        if (initialMovements.length) await tx.insert(stockMovements).values(initialMovements);
        return inserted;
      });
      imported += res.length;
    }
    revalidatePath("/pos/products");
    revalidatePath("/pos");
  }
  return { imported, skipped: errors.length, errors };
}

export async function createProduct(formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  const parsed = productSchema.safeParse({
    sku: formData.get("sku") || null,
    name: formData.get("name"),
    description: formData.get("description") || null,
    priceCents: formData.get("priceCents"),
    costCents: formData.get("costCents") || 0,
    stockQty: formData.get("stockQty") || 0,
    lowStockThreshold: formData.get("lowStockThreshold") || 5,
    active: true,
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  const receivedAt = parseMovementDate(formData.get("receivedAt"));
  if (receivedAt === "invalid") return { error: "Fecha de ingreso inválida" };

  await db.transaction(async (tx) => {
    const [product] = await tx
      .insert(products)
      .values({ ...parsed.data, tenantId: ctx.tenantId })
      .returning({ id: products.id });

    if (product && parsed.data.stockQty > 0) {
      await tx.insert(stockMovements).values({
        tenantId: ctx.tenantId,
        productId: product.id,
        qtyDelta: parsed.data.stockQty,
        reason: "initial",
        note: "Stock inicial",
        createdBy: ctx.userId,
        ...(receivedAt ? { createdAt: receivedAt } : {}),
      });
    }
  });
  revalidatePath("/pos/products");
  revalidatePath("/pos");
  return { success: true };
}

export async function updateProduct(id: string, formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  const parsed = productSchema.omit({ stockQty: true }).safeParse({
    sku: formData.get("sku") || null,
    name: formData.get("name"),
    description: formData.get("description") || null,
    priceCents: formData.get("priceCents"),
    costCents: formData.get("costCents") || 0,
    lowStockThreshold: formData.get("lowStockThreshold") || 5,
    active: formData.get("active") !== "false",
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  await db
    .update(products)
    .set(parsed.data)
    // Both id AND tenantId required: prevents cross-tenant IDOR
    .where(and(eq(products.id, id), eq(products.tenantId, ctx.tenantId)));

  revalidatePath("/pos/products");
  revalidatePath("/pos");
  return { success: true };
}

function parseMovementDate(value: FormDataEntryValue | null): Date | "invalid" | null {
  if (!value) return null;
  const ymd = String(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "invalid";
  const date = new Date(`${ymd}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? "invalid" : date;
}

/** Entrada, salida o ajuste manual: actualiza stock y kardex en una transacción. */
export async function registerProductMovement(input: {
  productId: string;
  type: "purchase" | "adjustment";
  delta: number;
  note?: string | null;
  occurredAt?: string | null;
}): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  const parsed = productMovementSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  const d = parsed.data;
  const occurredAt = parseMovementDate(d.occurredAt ?? null);
  if (occurredAt === "invalid") return { error: "Fecha de movimiento inválida" };

  try {
    await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(products)
        .set({ stockQty: sql`stock_qty + ${d.delta}` })
        .where(
          and(
            eq(products.id, d.productId),
            eq(products.tenantId, ctx.tenantId),
            d.delta < 0 ? gte(products.stockQty, -d.delta) : undefined,
          ),
        )
        .returning({ id: products.id });
      if (!updated) throw new Error("El producto no existe o el movimiento dejaría el stock en negativo");

      await tx.insert(stockMovements).values({
        tenantId: ctx.tenantId,
        productId: d.productId,
        qtyDelta: d.delta,
        reason: d.type,
        note: d.note || null,
        createdBy: ctx.userId,
        ...(occurredAt ? { createdAt: occurredAt } : {}),
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No fue posible registrar el movimiento" };
  }

  revalidatePath("/pos/products");
  revalidatePath("/pos");
  return { success: true };
}

/** Called from the client component — reads delta from the "qty" FormData field. */
export async function adjustStockFromForm(
  productId: string,
  fd: FormData,
): Promise<{ success: true } | { error: string }> {
  const delta = Number(fd.get("qty") ?? 0);
  return registerProductMovement({
    productId,
    type: "adjustment",
    delta,
    note: String(fd.get("note") ?? "").trim() || null,
    occurredAt: String(fd.get("occurredAt") ?? "").trim() || null,
  });
}

export async function deleteProduct(id: string): Promise<void> {
  const member = await requireActiveMembership();
  if (!member) return;
  if (!["owner", "admin"].includes(member.role)) return;
  const ctx = member;

  await db
    .update(products)
    .set({ deletedAt: new Date() })
    // Both id AND tenantId required: prevents cross-tenant soft-delete IDOR
    .where(and(eq(products.id, id), eq(products.tenantId, ctx.tenantId)));

  revalidatePath("/pos/products");
  revalidatePath("/pos");
}
