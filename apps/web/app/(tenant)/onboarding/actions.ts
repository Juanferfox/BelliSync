"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, tenantBranding, locations, tenants } from "@vitalsync/db";
import { requireActiveMembership } from "@/lib/require-membership";
import { normalizeCurrency } from "@/lib/money";

/**
 * Guarda las preferencias iniciales del negocio: idioma (cookie de locale) y
 * moneda (tenants.settings.currency). Primer paso del onboarding.
 */
export async function savePreferences(
  formData: FormData,
): Promise<{ error: string } | { success: true }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Solo el dueño o un admin puede hacer esto." };
  const ctx = member;

  const locale = formData.get("locale") === "en" ? "en" : "es";
  const currency = normalizeCurrency(formData.get("currency") as string | null);

  const store = await cookies();
  store.set("locale", locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });

  const current = await db.query.tenants.findFirst({
    where: eq(tenants.id, ctx.tenantId),
    columns: { settings: true },
  });
  await db
    .update(tenants)
    .set({ settings: { ...(current?.settings ?? {}), currency } })
    .where(eq(tenants.id, ctx.tenantId));

  return { success: true };
}

export async function saveBusinessInfo(
  formData: FormData,
): Promise<{ error: string } | { success: true }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Solo el dueño o un admin puede hacer esto." };
  const ctx = member;

  const appName = (formData.get("appName") as string | null)?.trim();
  if (!appName) return { error: "Business name is required" };

  // Upsert: create branding row if it doesn't exist yet, update appName if it does
  await db
    .insert(tenantBranding)
    .values({ tenantId: ctx.tenantId, appName })
    .onConflictDoUpdate({
      target: tenantBranding.tenantId,
      set: { appName, updatedAt: new Date() },
    });

  return { success: true };
}

export async function saveFirstLocation(
  formData: FormData,
): Promise<{ error: string } | { success: true }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Solo el dueño o un admin puede hacer esto." };
  const ctx = member;

  const name = (formData.get("name") as string | null)?.trim();
  if (!name) return { error: "Location name is required" };

  await db.insert(locations).values({
    tenantId: ctx.tenantId,
    name,
  });

  return { success: true };
}

// Step 3 is optional — staff invitation uses the existing staff CRUD flow.
// This action just marks onboarding as done and redirects.
export async function finishOnboarding(): Promise<never> {
  redirect("/dashboard");
}
