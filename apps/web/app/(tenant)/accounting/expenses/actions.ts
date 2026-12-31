"use server";

import { revalidatePath } from "next/cache";
import { db, expenses, expenseCategories, suppliers } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { actionHasFeature } from "@/lib/require-feature";
import type { ImportResult } from "@/lib/import/types";

const IMPORT_METHODS = new Set(["cash", "transfer", "card", "other"]);

/**
 * Importación masiva de gastos desde Excel (plan Scale). Resuelve la categoría
 * (y el proveedor opcional) por NOMBRE contra los existentes del tenant.
 */
export async function importExpenses(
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

  const [cats, sups] = await Promise.all([
    db.query.expenseCategories.findMany({
      where: eq(expenseCategories.tenantId, ctx.tenantId),
      columns: { id: true, name: true },
    }),
    db.query.suppliers.findMany({
      where: eq(suppliers.tenantId, ctx.tenantId),
      columns: { id: true, name: true },
    }),
  ]);
  const norm = (s: string) => s.toLowerCase().trim();
  const catByName = new Map(cats.map((c) => [norm(c.name), c.id]));
  const supByName = new Map(sups.map((s) => [norm(s.name), s.id]));

  const errors: ImportResult["errors"] = [];
  const toInsert: (typeof expenses.$inferInsert)[] = [];

  rows.forEach((r, idx) => {
    const row = idx + 1;
    const categoryId = catByName.get(norm(r.category ?? ""));
    if (!categoryId) {
      errors.push({ row, message: `Categoría no encontrada: "${r.category ?? ""}". Créala primero en Contabilidad.` });
      return;
    }
    const amountCents = Math.round(Number(r.amountCents));
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      errors.push({ row, message: "Monto inválido" });
      return;
    }
    const taxCents = Math.round(Number(r.taxCents || 0)) || 0;
    const date = r.date ? new Date(r.date) : new Date();
    if (Number.isNaN(date.getTime())) {
      errors.push({ row, message: "Fecha inválida (usa AAAA-MM-DD)" });
      return;
    }
    const method = norm(r.paymentMethod || "cash");
    if (!IMPORT_METHODS.has(method)) {
      errors.push({ row, message: `Método inválido: "${r.paymentMethod}" (cash/transfer/card/other)` });
      return;
    }
    const supplierId = r.supplier ? (supByName.get(norm(r.supplier)) ?? null) : null;

    toInsert.push({
      tenantId: ctx.tenantId,
      categoryId,
      supplierId,
      date,
      amountCents,
      taxCents,
      totalCents: amountCents + taxCents,
      paymentMethod: method,
      description: r.description || null,
    });
  });

  let imported = 0;
  if (toInsert.length > 0) {
    const BATCH = 200;
    for (let i = 0; i < toInsert.length; i += BATCH) {
      const res = await db.insert(expenses).values(toInsert.slice(i, i + BATCH)).returning({ id: expenses.id });
      imported += res.length;
    }
    revalidatePath("/accounting/expenses");
  }
  return { imported, skipped: errors.length, errors };
}

export async function createExpense(formData: FormData): Promise<void> {
  if (!(await actionHasFeature("accounting"))) {
    throw new Error("Tu plan no incluye contabilidad. Mejora a Plus para usarla.");
  }
  const member = await requireActiveMembership();
  if (!member) return;
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return; // Forbidden

  const amountCents = Number(formData.get("amountCents")) || 0;
  const taxCents = Number(formData.get("taxCents")) || 0;

  await db.insert(expenses).values({
    tenantId: ctx.tenantId,
    categoryId: formData.get("categoryId") as string,
    date: new Date((formData.get("date") as string) || Date.now()),
    amountCents,
    taxCents,
    totalCents: amountCents + taxCents,
    paymentMethod: (formData.get("paymentMethod") as string) || "cash",
    description: (formData.get("description") as string) || null,
    supplierId: (formData.get("supplierId") as string) || null,
  });
  revalidatePath("/accounting/expenses");
}

/**
 * Edita un gasto existente (para corregir errores). Permite cambiar la fecha,
 * por lo que también sirve para reasignar el periodo de un gasto mal cargado.
 */
export async function updateExpense(
  id: string,
  formData: FormData,
): Promise<{ success: true } | { error: string }> {
  if (!(await actionHasFeature("accounting"))) {
    return { error: "Tu plan no incluye contabilidad." };
  }
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const categoryId = formData.get("categoryId") as string;
  if (!categoryId) return { error: "La categoría es obligatoria" };

  const amountCents = Number(formData.get("amountCents")) || 0;
  const taxCents = Number(formData.get("taxCents")) || 0;
  if (amountCents <= 0) return { error: "El monto debe ser mayor a 0" };

  const dateRaw = (formData.get("date") as string) || "";
  const date = dateRaw ? new Date(dateRaw) : new Date();
  if (Number.isNaN(date.getTime())) return { error: "Fecha inválida" };

  const res = await db
    .update(expenses)
    .set({
      categoryId,
      date,
      amountCents,
      taxCents,
      totalCents: amountCents + taxCents,
      paymentMethod: (formData.get("paymentMethod") as string) || "cash",
      description: (formData.get("description") as string) || null,
      supplierId: (formData.get("supplierId") as string) || null,
    })
    .where(and(eq(expenses.id, id), eq(expenses.tenantId, ctx.tenantId)))
    .returning({ id: expenses.id });

  if (res.length === 0) return { error: "Gasto no encontrado" };
  revalidatePath("/accounting/expenses");
  return { success: true };
}

/** Elimina un gasto de forma permanente (corrección de errores). */
export async function deleteExpense(
  id: string,
): Promise<{ success: true } | { error: string }> {
  if (!(await actionHasFeature("accounting"))) {
    return { error: "Tu plan no incluye contabilidad." };
  }
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const res = await db
    .delete(expenses)
    .where(and(eq(expenses.id, id), eq(expenses.tenantId, ctx.tenantId)))
    .returning({ id: expenses.id });

  if (res.length === 0) return { error: "Gasto no encontrado" };
  revalidatePath("/accounting/expenses");
  return { success: true };
}
