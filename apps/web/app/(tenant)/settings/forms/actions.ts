"use server";

import { revalidatePath } from "next/cache";
import { db, formTemplates } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { actionHasFeature } from "@/lib/require-feature";
import { getBuiltinTemplate } from "@/lib/clinical-templates";
import { parseFormTemplate } from "@/lib/form-template-validation";
import { normalizeSchema, type AnyFormSchema } from "@/lib/form-schema";

async function editorMembership() {
  const member = await requireActiveMembership();
  if (!member || !["owner", "admin"].includes(member.role)) return null;
  if (!await actionHasFeature("forms")) return null;
  return member;
}

export async function saveTemplate(input: unknown, id?: string): Promise<
  { success: true; id: string } | { success: false; error: string }
> {
  const member = await editorMembership();
  if (!member) return { success: false, error: "No tienes permisos para editar formularios." };
  const parsed = parseFormTemplate(input);
  if (!parsed.success) return parsed;
  const data = parsed.data;
  if (id) {
    const existing = await db.query.formTemplates.findFirst({
      where: and(eq(formTemplates.id, id), eq(formTemplates.tenantId, member.tenantId)),
    });
    if (!existing) return { success: false, error: "No se encontró la plantilla." };
    const revision = normalizeSchema(existing.schema as AnyFormSchema).revision ?? 1;
    await db.update(formTemplates).set({
      ...data,
      schema: { ...data.schema, revision: revision + 1 },
      schemaVersion: 2,
      // Una adaptación deja de ser copia del catálogo; reinstalarlo no la pisa.
      builtinKey: null,
    }).where(and(eq(formTemplates.id, id), eq(formTemplates.tenantId, member.tenantId)));
    revalidatePath("/settings/forms");
    return { success: true, id };
  }
  const [created] = await db.insert(formTemplates).values({
    tenantId: member.tenantId, ...data,
    schema: { ...data.schema, revision: 1 }, schemaVersion: 2,
  }).returning({ id: formTemplates.id });
  if (!created) return { success: false, error: "No se pudo crear la plantilla." };
  revalidatePath("/settings/forms");
  return { success: true, id: created.id };
}

/** Instalación explícita una sola vez: nunca actualiza una copia del tenant. */
export async function installBuiltinTemplate(builtinKey: string): Promise<void> {
  const member = await editorMembership();
  if (!member) return;
  const builtin = getBuiltinTemplate(builtinKey);
  if (!builtin) return;
  const existing = await db.query.formTemplates.findFirst({
    where: and(eq(formTemplates.tenantId, member.tenantId), eq(formTemplates.builtinKey, builtin.key)),
    columns: { id: true },
  });
  if (existing) return;
  const { key: _key, ...input } = builtin;
  const parsed = parseFormTemplate(input);
  if (!parsed.success) throw new Error(parsed.error);
  await db.insert(formTemplates).values({
    tenantId: member.tenantId, ...parsed.data, schemaVersion: 2, builtinKey: builtin.key,
  });
  revalidatePath("/settings/forms");
}

/** Copia explícita de la versión actual del catálogo; no modifica instalaciones previas. */
export async function copyBuiltinTemplate(builtinKey: string): Promise<void> {
  const member = await editorMembership();
  if (!member) return;
  const builtin = getBuiltinTemplate(builtinKey);
  if (!builtin) return;
  const { key: _key, ...input } = builtin;
  const parsed = parseFormTemplate({ ...input, name: `${builtin.name} (copia)` });
  if (!parsed.success) throw new Error(parsed.error);
  await db.insert(formTemplates).values({
    tenantId: member.tenantId, ...parsed.data, schemaVersion: 2,
  });
  revalidatePath("/settings/forms");
}

export async function duplicateTemplate(id: string): Promise<void> {
  const member = await editorMembership();
  if (!member) return;
  const existing = await db.query.formTemplates.findFirst({
    where: and(eq(formTemplates.id, id), eq(formTemplates.tenantId, member.tenantId)),
  });
  if (!existing) return;
  const parsed = parseFormTemplate({
    name: `${existing.name.slice(0, 190)} (copia)`, description: existing.description ?? "",
    appliesTo: existing.appliesTo, schema: normalizeSchema(existing.schema as AnyFormSchema),
  });
  if (!parsed.success) throw new Error(parsed.error);
  await db.insert(formTemplates).values({
    tenantId: member.tenantId, ...parsed.data,
    schema: { ...parsed.data.schema, revision: 1 }, schemaVersion: 2,
  });
  revalidatePath("/settings/forms");
}

export async function toggleTemplate(id: string): Promise<void> {
  const member = await editorMembership();
  if (!member) return;
  const tmpl = await db.query.formTemplates.findFirst({
    where: and(eq(formTemplates.id, id), eq(formTemplates.tenantId, member.tenantId)),
  });
  if (!tmpl) return;
  await db.update(formTemplates).set({ active: !tmpl.active })
    .where(and(eq(formTemplates.id, id), eq(formTemplates.tenantId, member.tenantId)));
  revalidatePath("/settings/forms");
}
