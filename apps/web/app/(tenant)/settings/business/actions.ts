"use server";

import { revalidatePath } from "next/cache";
import { db, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { normalizeCurrency } from "@/lib/money";

/**
 * Cambia la moneda del negocio (COP/USD). Se guarda en tenants.settings.currency.
 * Afecta el formateo de todos los montos vía formatMoney(amount, currency).
 */
export async function updateCurrency(
  formData: FormData,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const currency = normalizeCurrency(formData.get("currency") as string | null);

  const current = await db.query.tenants.findFirst({
    where: eq(tenants.id, ctx.tenantId),
    columns: { settings: true },
  });
  const settings = { ...(current?.settings ?? {}), currency };

  await db.update(tenants).set({ settings }).where(eq(tenants.id, ctx.tenantId));
  revalidatePath("/settings/business");
  return { success: true };
}
