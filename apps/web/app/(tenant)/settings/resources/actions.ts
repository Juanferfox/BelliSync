"use server";

import { revalidatePath } from "next/cache";
import { db, resources } from "@vitalsync/db";
import { eq, and } from "drizzle-orm";
import { resourceSchema } from "@/lib/schemas/resource";
import { requireActiveMembership } from "@/lib/require-membership";

export async function createResource(formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const parsed = resourceSchema.safeParse({
    name: formData.get("name"),
    locationId: formData.get("locationId") || null,
    type: formData.get("type"),
    isActive: formData.get("isActive") !== "false",
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  await db.insert(resources).values({ ...parsed.data, tenantId: ctx.tenantId });
  revalidatePath("/settings/resources");
}

export async function updateResource(id: string, formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };
  const parsed = resourceSchema.safeParse({
    name: formData.get("name"),
    locationId: formData.get("locationId") || null,
    type: formData.get("type"),
    isActive: formData.get("isActive") !== "false",
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  await db.update(resources).set(parsed.data).where(and(eq(resources.id, id), eq(resources.tenantId, ctx.tenantId)));
  revalidatePath("/settings/resources");
}

export async function deleteResource(id: string) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };
  await db
    .update(resources)
    .set({ deletedAt: new Date() })
    .where(and(eq(resources.id, id), eq(resources.tenantId, ctx.tenantId)));
  revalidatePath("/settings/resources");
}
