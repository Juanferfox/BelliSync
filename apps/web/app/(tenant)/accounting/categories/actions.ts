"use server";

import { revalidatePath } from "next/cache";
import { db, expenseCategories, expenses } from "@vitalsync/db";
import { eq, and, count } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { actionHasFeature } from "@/lib/require-feature";

export async function createCategory(formData: FormData) {
  if (!(await actionHasFeature("accounting"))) {
    throw new Error("Tu plan no incluye contabilidad. Mejora a Plus para usarla.");
  }
  const member = await requireActiveMembership();
  if (!member) return;
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return; // Forbidden
  await db.insert(expenseCategories).values({
    tenantId: ctx.tenantId,
    name: formData.get("name") as string,
    deductible: formData.get("deductible") !== "false",
  });
  revalidatePath("/accounting/categories");
}

export async function updateCategory(
  id: string,
  formData: FormData,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  const name = (formData.get("name") as string)?.trim();
  if (!name) return { error: "El nombre es obligatorio." };
  const deductible = formData.get("deductible") !== "false";

  await db
    .update(expenseCategories)
    .set({ name, deductible })
    .where(and(eq(expenseCategories.id, id), eq(expenseCategories.tenantId, member.tenantId)));
  revalidatePath("/accounting/categories");
  return { success: true };
}

export async function deleteCategory(id: string): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  const [agg] = await db
    .select({ value: count() })
    .from(expenses)
    .where(and(eq(expenses.categoryId, id), eq(expenses.tenantId, member.tenantId)));
  const inUse = Number(agg?.value ?? 0);
  if (inUse > 0) {
    return { error: "No se puede eliminar: hay gastos registrados con esta categoría." };
  }

  await db
    .delete(expenseCategories)
    .where(and(eq(expenseCategories.id, id), eq(expenseCategories.tenantId, member.tenantId)));
  revalidatePath("/accounting/categories");
  return { success: true };
}
