"use server";

import { revalidatePath } from "next/cache";
import { db, clients } from "@vitalsync/db";
import { eq, and } from "drizzle-orm";
import { clientSchema } from "@/lib/schemas/client";
import { requireActiveMembership } from "@/lib/require-membership";
import { actionHasFeature } from "@/lib/require-feature";
import type { ImportResult } from "@/lib/import/types";

export async function createClient(formData: FormData): Promise<
  { success: true; client: { id: string; name: string; phone: string | null } }
  | { error: string | Record<string, string[] | undefined> }
> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  const tagsRaw = formData.get("tags") as string;
  const tags = tagsRaw ? tagsRaw.split(",").map((t) => t.trim()).filter(Boolean) : [];

  const parsed = clientSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email") || null,
    phone: formData.get("phone") || null,
    dob: formData.get("dob") || null,
    tags,
    notes: formData.get("notes") || null,
    documentId: formData.get("documentId") || null,
    address: formData.get("address") || null,
    city: formData.get("city") || null,
    neighborhood: formData.get("neighborhood") || null,
    department: formData.get("department") || null,
    country: formData.get("country") || "CO",
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  const { dob, ...rest } = parsed.data;
  const [client] = await db.insert(clients).values({
    ...rest,
    dob: dob || null,
    tenantId: ctx.tenantId,
  }).returning({ id: clients.id, name: clients.name, phone: clients.phone });
  if (!client) return { error: "No se pudo crear el cliente" };
  revalidatePath("/clients");
  revalidatePath("/calendar");
  revalidatePath("/calendar/new");
  return { success: true as const, client };
}

export async function updateClient(id: string, formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  const tagsRaw = formData.get("tags") as string;
  const tags = tagsRaw ? tagsRaw.split(",").map((t) => t.trim()).filter(Boolean) : [];

  const parsed = clientSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email") || null,
    phone: formData.get("phone") || null,
    dob: formData.get("dob") || null,
    tags,
    notes: formData.get("notes") || null,
    documentId: formData.get("documentId") || null,
    address: formData.get("address") || null,
    city: formData.get("city") || null,
    neighborhood: formData.get("neighborhood") || null,
    department: formData.get("department") || null,
    country: formData.get("country") || "CO",
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  const { dob, ...rest } = parsed.data;
  const [updated] = await db.update(clients).set({ ...rest, dob: dob || null })
    .where(and(eq(clients.id, id), eq(clients.tenantId, ctx.tenantId)))
    .returning({ id: clients.id });
  if (!updated) return { error: "Cliente no encontrado" };
  revalidatePath("/clients");
  revalidatePath(`/clients/${id}`);
  revalidatePath("/calendar");
  revalidatePath("/calendar/new");
  revalidatePath("/pos");
  return { success: true as const };
}

/**
 * Importación masiva de clientes desde Excel (plan Scale). Recibe filas ya
 * mapeadas (clave destino → string) del wizard, valida cada una con clientSchema
 * e inserta las válidas. Devuelve conteo + errores por fila.
 */
export async function importClients(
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
  const toInsert: (typeof clients.$inferInsert)[] = [];

  rows.forEach((r, idx) => {
    const tags = (r.tags ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const parsed = clientSchema.safeParse({
      name: r.name,
      email: r.email || null,
      phone: r.phone || null,
      dob: r.dob || null,
      tags,
      notes: r.notes || null,
      documentId: r.documentId || null,
      address: r.address || null,
      city: r.city || null,
      country: "CO",
    });
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      errors.push({ row: idx + 1, message: first ? `${first.path.join(".")}: ${first.message}` : "Datos inválidos" });
      return;
    }
    const { dob, ...rest } = parsed.data;
    toInsert.push({ ...rest, dob: dob || null, tenantId: ctx.tenantId });
  });

  let imported = 0;
  if (toInsert.length > 0) {
    // Inserta en lotes para no exceder límites de parámetros.
    const BATCH = 200;
    for (let i = 0; i < toInsert.length; i += BATCH) {
      const chunk = toInsert.slice(i, i + BATCH);
      const res = await db.insert(clients).values(chunk).returning({ id: clients.id });
      imported += res.length;
    }
    revalidatePath("/clients");
  }

  return { imported, skipped: errors.length, errors };
}

export async function deleteClient(id: string): Promise<void> {
  const member = await requireActiveMembership();
  if (!member) return;
  if (!["owner", "admin"].includes(member.role)) return;
  const ctx = member;
  await db.delete(clients).where(and(eq(clients.id, id), eq(clients.tenantId, ctx.tenantId)));
  revalidatePath("/clients");
}
