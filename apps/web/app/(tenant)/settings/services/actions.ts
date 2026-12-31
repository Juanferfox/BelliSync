"use server";

import { revalidatePath } from "next/cache";
import { db, services, serviceResources, resources, serviceCategories } from "@vitalsync/db";
import { eq, and, inArray } from "drizzle-orm";
import { serviceSchema } from "@/lib/schemas/service";
import { requireActiveMembership } from "@/lib/require-membership";

/** Crea una categoría de servicios (opcional para clasificar el catálogo). */
export async function createServiceCategory(formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "El nombre de la categoría es obligatorio." };
  if (name.length > 100) return { error: "Máximo 100 caracteres." };

  await db.insert(serviceCategories).values({ tenantId: ctx.tenantId, name });
  revalidatePath("/settings/services");
}

/** Elimina una categoría. Los servicios que la usaban quedan sin categoría (FK SET NULL). */
export async function deleteServiceCategory(id: string) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  await db
    .delete(serviceCategories)
    .where(and(eq(serviceCategories.id, id), eq(serviceCategories.tenantId, ctx.tenantId)));
  revalidatePath("/settings/services");
}

export async function createService(formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const resourceIds = formData.getAll("resourceIds") as string[];

  const parsed = serviceSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") || null,
    categoryId: formData.get("categoryId") || null,
    durationMinutes: formData.get("durationMinutes"),
    priceCents: formData.get("priceCents"),
    costCents: formData.get("costCents") || 0,
    color: formData.get("color") || null,
    bufferBeforeMinutes: formData.get("bufferBeforeMinutes") || 0,
    bufferAfterMinutes: formData.get("bufferAfterMinutes") || 0,
    commissionPercent: formData.get("commissionPercent") || 0,
    sessions: formData.get("sessions") || 1,
    resourceIds,
    isActive: formData.get("isActive") !== "false",
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  const { resourceIds: _, ...data } = parsed.data;
  const [s] = await db
    .insert(services)
    .values({ ...data, tenantId: ctx.tenantId })
    .returning({ id: services.id });

  if (s && resourceIds.length > 0) {
    // Only insert resourceIds that actually belong to this tenant
    const ownedResources = await db
      .select({ id: resources.id })
      .from(resources)
      .where(and(inArray(resources.id, resourceIds), eq(resources.tenantId, ctx.tenantId)));
    const validResourceIds = ownedResources.map((r) => r.id);

    if (validResourceIds.length > 0) {
      await db.insert(serviceResources).values(
        validResourceIds.map((rid) => ({ serviceId: s.id, resourceId: rid })),
      );
    }
  }

  revalidatePath("/settings/services");
}

export async function updateService(id: string, formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const resourceIds = formData.getAll("resourceIds") as string[];

  const parsed = serviceSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") || null,
    categoryId: formData.get("categoryId") || null,
    durationMinutes: formData.get("durationMinutes"),
    priceCents: formData.get("priceCents"),
    costCents: formData.get("costCents") || 0,
    color: formData.get("color") || null,
    bufferBeforeMinutes: formData.get("bufferBeforeMinutes") || 0,
    bufferAfterMinutes: formData.get("bufferAfterMinutes") || 0,
    commissionPercent: formData.get("commissionPercent") || 0,
    sessions: formData.get("sessions") || 1,
    resourceIds,
    isActive: formData.get("isActive") !== "false",
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  const { resourceIds: _, ...data } = parsed.data;

  // Verify service belongs to this tenant before touching join table — otherwise
  // an attacker with another tenant's serviceId could wipe its serviceResources rows.
  const owned = await db.query.services.findFirst({
    where: and(eq(services.id, id), eq(services.tenantId, ctx.tenantId)),
    columns: { id: true },
  });
  if (!owned) return { error: "Service not found" };

  await db.update(services).set(data).where(and(eq(services.id, id), eq(services.tenantId, ctx.tenantId)));

  await db.delete(serviceResources).where(eq(serviceResources.serviceId, id));
  if (resourceIds.length > 0) {
    // Only insert resourceIds that actually belong to this tenant
    const ownedResources = await db
      .select({ id: resources.id })
      .from(resources)
      .where(and(inArray(resources.id, resourceIds), eq(resources.tenantId, ctx.tenantId)));
    const validResourceIds = ownedResources.map((r) => r.id);

    if (validResourceIds.length > 0) {
      await db.insert(serviceResources).values(
        validResourceIds.map((rid) => ({ serviceId: id, resourceId: rid })),
      );
    }
  }

  revalidatePath("/settings/services");
}

export async function deleteService(id: string) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const owned = await db.query.services.findFirst({
    where: and(eq(services.id, id), eq(services.tenantId, ctx.tenantId)),
    columns: { id: true },
  });
  if (!owned) return { error: "Service not found" };

  await db
    .update(services)
    .set({ deletedAt: new Date() })
    .where(and(eq(services.id, id), eq(services.tenantId, ctx.tenantId)));
  revalidatePath("/settings/services");
}
