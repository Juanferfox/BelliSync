"use server";

import { revalidatePath } from "next/cache";
import { db, locations } from "@vitalsync/db";
import { eq, and, isNull } from "drizzle-orm";
import { locationSchema } from "@/lib/schemas/location";
import { requireActiveMembership } from "@/lib/require-membership";
import { getTenantSubscription } from "@/lib/subscription";
import { getPlanLimits, checkPlanLimit } from "@/lib/entitlements";

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // strip accents
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

export async function createLocation(formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const parsed = locationSchema.safeParse({
    name: formData.get("name"),
    address: formData.get("address") || null,
    city: formData.get("city") || null,
    phone: formData.get("phone") || null,
    timezone: formData.get("timezone") || null,
    isActive: formData.get("isActive") !== "false",
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  // Tope de sedes según el plan.
  const sub = await getTenantSubscription(ctx.tenantId);
  const current = await db.$count(
    locations,
    and(eq(locations.tenantId, ctx.tenantId), isNull(locations.deletedAt)),
  );
  try {
    checkPlanLimit(current, getPlanLimits(sub?.plan).locations, "sede");
  } catch (e) {
    return { error: (e as Error).message };
  }

  const slug = toSlug(parsed.data.name);
  await db.insert(locations).values({ ...parsed.data, slug, tenantId: ctx.tenantId });
  revalidatePath("/settings/locations");
}

export async function updateLocation(id: string, formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const parsed = locationSchema.safeParse({
    name: formData.get("name"),
    address: formData.get("address") || null,
    city: formData.get("city") || null,
    phone: formData.get("phone") || null,
    timezone: formData.get("timezone") || null,
    isActive: formData.get("isActive") !== "false",
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  const slug = toSlug(parsed.data.name);
  await db
    .update(locations)
    .set({ ...parsed.data, slug })
    .where(and(eq(locations.id, id), eq(locations.tenantId, ctx.tenantId)));
  revalidatePath("/settings/locations");
}

export async function deleteLocation(id: string) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };
  await db
    .update(locations)
    .set({ deletedAt: new Date() })
    .where(and(eq(locations.id, id), eq(locations.tenantId, ctx.tenantId)));
  revalidatePath("/settings/locations");
}
