"use server";

import { revalidatePath } from "next/cache";
import { db, suppliers } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { actionHasFeature } from "@/lib/require-feature";

export async function createSupplier(formData: FormData): Promise<void> {
  if (!(await actionHasFeature("accounting"))) {
    throw new Error("Tu plan no incluye contabilidad. Mejora a Plus para usarla.");
  }
  const member = await requireActiveMembership();
  if (!member) return;
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return; // Forbidden
  await db.insert(suppliers).values({
    tenantId: ctx.tenantId,
    nit: (formData.get("nit") as string) || null,
    name: formData.get("name") as string,
    email: (formData.get("email") as string) || null,
    phone: (formData.get("phone") as string) || null,
    termsDays: Number(formData.get("termsDays")) || 30,
  });
  revalidatePath("/accounting/suppliers");
}

export async function updateSupplier(
  id: string,
  formData: FormData,
): Promise<{ success: true } | { error: string }> {
  if (!(await actionHasFeature("accounting"))) {
    return { error: "Tu plan no incluye contabilidad. Mejora a Plus para usarla." };
  }
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  const name = (formData.get("name") as string)?.trim();
  if (!name) return { error: "El nombre es obligatorio." };

  await db
    .update(suppliers)
    .set({
      name,
      nit: (formData.get("nit") as string) || null,
      email: (formData.get("email") as string) || null,
      phone: (formData.get("phone") as string) || null,
      termsDays: Number(formData.get("termsDays")) || 30,
    })
    .where(and(eq(suppliers.id, id), eq(suppliers.tenantId, member.tenantId)));
  revalidatePath("/accounting/suppliers");
  return { success: true };
}

export async function deleteSupplier(id: string): Promise<void> {
  if (!(await actionHasFeature("accounting"))) {
    throw new Error("Tu plan no incluye contabilidad. Mejora a Plus para usarla.");
  }
  const member = await requireActiveMembership();
  if (!member) return;
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return; // Forbidden
  await db
    .update(suppliers)
    .set({ deletedAt: new Date() })
    .where(and(eq(suppliers.id, id), eq(suppliers.tenantId, ctx.tenantId)));
  revalidatePath("/accounting/suppliers");
}
