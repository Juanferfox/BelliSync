"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import {
  db,
  formTemplates,
  clients,
  clientForms,
  tenants,
  tenantBranding,
  bookings,
} from "@vitalsync/db";
import { and, eq, sql } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import {
  buildPdfSections,
  orderPhotos,
  photoKindLabel,
  renderFormPdf,
  type PdfImageData,
  type PdfPhoto,
} from "@/lib/forms-pdf";
import {
  downloadFromR2,
  isR2Configured,
  tenantKey,
  uploadToR2,
} from "@/lib/storage-r2";
import {
  normalizeSchema,
  validateRequired,
  type AnyFormSchema,
  type FormValues,
  type PhotoRef,
} from "@/lib/form-schema";

import { createDocumentSnapshot, readDocumentSnapshot, requiredSignatureRoles, validateSignatures, valuesForRole, reusableSections, type DocumentSignature, type SignatureInput } from "@/lib/form-document";

type ActionResult<T = unknown> = ({ success: true } & T) | { error: string };

const EDIT_ROLES = ["owner", "admin", "staff", "reception"];

/* ── Helpers ─────────────────────────────────────────────────────────────── */

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** Descarga una imagen y la deja lista para incrustar en el PDF. */
async function fetchImage(source: {
  key?: string;
  url?: string;
}): Promise<PdfImageData | null> {
  try {
    let buf: Buffer;
    if (source.key) {
      buf = await downloadFromR2(source.key);
    } else if (source.url) {
      const res = await fetch(source.url);
      if (!res.ok) return null;
      buf = Buffer.from(await res.arrayBuffer());
    } else {
      return null;
    }
    // PNG empieza con \x89PNG; cualquier otra cosa la tratamos como JPEG.
    const format = buf.subarray(0, 4).toString("hex") === "89504e47" ? "png" : "jpg";
    return { data: buf, format };
  } catch {
    // Una foto o un logo que no se puede leer no debe tumbar el PDF completo.
    return null;
  }
}

/**
 * Genera el PDF de un registro y lo sube a R2. Devuelve la key.
 * Se vuelve a generar en cada guardado para que el archivo descargable
 * siempre refleje el estado actual de la historia.
 */
async function generateAndStorePdf(args: {
  tenantId: string;
  tenantName: string;
  logoUrl: string | null;
  templateName: string;
  templateDescription: string | null;
  schema: AnyFormSchema;
  values: FormValues;
  clientId: string;
  clientName: string;
  signatures: DocumentSignature[];
  isDraft: boolean;
}): Promise<string> {
  const schema = normalizeSchema(args.schema, args.templateName);

  // Fotos: descargar en paralelo y agrupar por campo.
  const photosByField: Record<string, PdfPhoto[]> = {};
  for (const section of schema.sections) {
    for (const field of section.fields) {
      if (field.type !== "photos") continue;
      const refs = orderPhotos((args.values[field.key] as PhotoRef[]) ?? []);
      const loaded = await Promise.all(
        refs.map(async (ref): Promise<PdfPhoto | null> => {
          const image = await fetchImage({ key: ref.key });
          return image
            ? { image, caption: ref.caption, kindLabel: photoKindLabel(ref.kind) }
            : null;
        }),
      );
      photosByField[field.key] = loaded.filter((p): p is PdfPhoto => p !== null);
    }
  }

  const logo = args.logoUrl ? await fetchImage({ url: args.logoUrl }) : null;

  const pdf = await renderFormPdf({
    tenantName: args.tenantName,
    logo,
    documentTitle: args.templateName,
    documentSubtitle: args.templateDescription,
    clientName: args.clientName,
    sections: buildPdfSections(schema, args.values, photosByField),
    signatures: args.signatures.map((signature) => ({ ...signature, signedAt: new Date(signature.signedAt) })),
    generatedAt: new Date(),
    isDraft: args.isDraft,
  });

  const key = tenantKey(
    args.tenantId,
    "forms",
    args.clientId,
    `${Date.now()}-${slugify(args.templateName) || "form"}.pdf`,
  );
  await uploadToR2({ key, body: pdf, contentType: "application/pdf" });
  return key;
}

/* ── Actions ─────────────────────────────────────────────────────────────── */

/**
 * Crea un registro en blanco y devuelve su ID; el navegador abre el editor en el mismo dominio.
 * La historia clínica nace como borrador: se llena a lo largo del tratamiento
 * y se firma al final.
 */
export async function startClinicalRecord(
  clientId: string,
  templateId: string,
  bookingId?: string | FormData,
): Promise<ActionResult<{ formId: string }>> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Tu sesión no está disponible. Vuelve a entrar al panel." };
  if (!EDIT_ROLES.includes(member.role)) return { error: "No tienes permiso para crear formularios." };

  const [template, client] = await Promise.all([
    db.query.formTemplates.findFirst({
      where: and(
        eq(formTemplates.id, templateId),
        eq(formTemplates.tenantId, member.tenantId),
        eq(formTemplates.active, true),
      ),
    }),
    db.query.clients.findFirst({
      where: and(eq(clients.id, clientId), eq(clients.tenantId, member.tenantId)),
      columns: { id: true, name: true, documentId: true },
    }),
  ]);
  if (!template || !client) return { error: "La plantilla o el cliente ya no están disponibles." };
  const selectedBookingId = typeof bookingId === "string" ? bookingId : undefined;
  if (selectedBookingId) {
    const booking = await db.query.bookings.findFirst({ where: and(eq(bookings.id, selectedBookingId), eq(bookings.tenantId, member.tenantId), eq(bookings.clientId, clientId)), columns: { id: true } });
    if (!booking) return { error: "La cita no está disponible para este cliente." };
  }

  let snapshot;
  try { snapshot = createDocumentSnapshot(template, client); } catch { return { error: "No se pudo preparar la plantilla." }; }
  const [row] = await db
    .insert(clientForms)
    .values({
      tenantId: member.tenantId,
      clientId,
      templateId,
      bookingId: selectedBookingId ?? null,
      files: { documentSnapshot: snapshot },
      title: template.name,
      status: "draft",
      data: {},
      createdBy: member.userId,
      updatedBy: member.userId,
    })
    .returning({ id: clientForms.id });

  if (!row) return { error: "No se pudo crear el formulario." };
  revalidatePath(`/clients/${clientId}`);
  return { success: true, formId: row.id };
}

/**
 * Guarda el registro. Con `sign` presente lo cierra: valida los campos
 * obligatorios, adjunta la firma y lo marca como firmado.
 */
export async function saveClinicalRecord(input: {
  formId: string;
  values: Record<string, unknown>;
  expectedVersion: string;
  reviewedFrom?: { recordId: string; sectionIds: string[] };
  sign?: { signatures: SignatureInput[] } | null;
}): Promise<ActionResult<{ formId: string; version: string; warning?: string }>> {
  const member = await requireActiveMembership();
  if (!member) return { error: "No autorizado." };
  if (!EDIT_ROLES.includes(member.role)) return { error: "No tienes permiso para editar." };
  const record = await db.query.clientForms.findFirst({
    where: and(eq(clientForms.id, input.formId), eq(clientForms.tenantId, member.tenantId)),
    extras: { versionToken: sql<string>`${clientForms.updatedAt}::text`.as("version_token") },
  });
  if (!record) return { error: "Registro no encontrado." };
  if (record.status !== "draft") return { error: "Este documento ya está firmado y no se puede modificar." };
  if (!input.expectedVersion || input.expectedVersion !== record.versionToken) return { error: "El documento cambió. Recarga antes de guardar." };
  const [template, client, tenant, branding] = await Promise.all([
    db.query.formTemplates.findFirst({ where: and(eq(formTemplates.id, record.templateId), eq(formTemplates.tenantId, member.tenantId)) }),
    db.query.clients.findFirst({ where: and(eq(clients.id, record.clientId), eq(clients.tenantId, member.tenantId)), columns: { id: true, name: true, documentId: true } }),
    db.query.tenants.findFirst({ where: eq(tenants.id, member.tenantId), columns: { name: true } }),
    db.query.tenantBranding.findFirst({ where: eq(tenantBranding.tenantId, member.tenantId), columns: { logoUrl: true } }),
  ]);
  if (!template || !client || !tenant) return { error: "Datos no encontrados." };
  if (record.bookingId) {
    const booking = await db.query.bookings.findFirst({ where: and(eq(bookings.id, record.bookingId), eq(bookings.tenantId, member.tenantId), eq(bookings.clientId, record.clientId)), columns: { id: true } });
    if (!booking) return { error: "La cita no pertenece a este cliente y negocio." };
  }
  let snapshot;
  try { snapshot = readDocumentSnapshot(record.files) ?? createDocumentSnapshot(template, client); }
  catch { return { error: "No se pudo leer la copia original del documento." }; }
  const schema = snapshot.schema;
  let values: FormValues;
  try { values = valuesForRole(schema, input.values, (record.data ?? {}) as FormValues, member.role, member.tenantId); }
  catch (error) { return { error: error instanceof Error ? error.message : "No se puede modificar la sección profesional." }; }
  const signing = !!input.sign;
  const signatureInputs = input.sign?.signatures ?? [];
  if (signing) {
    if (!requiredSignatureRoles(schema).length) return { error: "Esta plantilla no requiere firma." };
    const missing = validateRequired(schema, values);
    if (missing.length) return { error: `Faltan campos obligatorios: ${missing.join(", ")}` };
    const error = validateSignatures(schema, signatureInputs, member.role);
    if (error) return { error };
  }
  let reviewMetadata: Record<string, unknown> = {};
  if (input.reviewedFrom) {
    const previous = await db.query.clientForms.findFirst({ where: and(eq(clientForms.id, input.reviewedFrom.recordId), eq(clientForms.tenantId, member.tenantId), eq(clientForms.clientId, record.clientId), eq(clientForms.templateId, record.templateId)) });
    if (!previous || previous.id === record.id) return { error: "No se encontró el antecedente para revisión." };
    let priorSnapshot;
    try { priorSnapshot = readDocumentSnapshot(previous.files); } catch { return { error: "La copia anterior no es válida." }; }
    const allowed = priorSnapshot ? reusableSections(schema, priorSnapshot.schema, (previous.data ?? {}) as FormValues, {}) : [];
    if (!input.reviewedFrom.sectionIds.length || input.reviewedFrom.sectionIds.some((id) => !allowed.some((section) => section.id === id))) return { error: "Estas secciones no permiten reutilizar respuestas." };
    reviewMetadata = { previousReview: { recordId: previous.id, sectionIds: input.reviewedFrom.sectionIds, reviewedAt: new Date().toISOString(), reviewedBy: member.userId } };
  }
  const existingFiles = { ...((record.files ?? {}) as Record<string, unknown>), ...reviewMetadata };
  // Primero preserva respuestas y copia documental. Si R2 falla, queda un borrador recuperable.
  const now = new Date(Math.max(Date.now(), record.updatedAt.getTime() + 1));
  const { pdf: _oldPdf, ...draftFiles } = existingFiles;
  const [draft] = await db.update(clientForms).set({ data: values, files: { ...draftFiles, documentSnapshot: snapshot }, signatureUrl: null, updatedBy: member.userId, updatedAt: now })
    .where(and(eq(clientForms.id, record.id), eq(clientForms.tenantId, member.tenantId), eq(clientForms.status, "draft"), sql`${clientForms.updatedAt}::text = ${record.versionToken}`))
    .returning({ version: sql<string>`${clientForms.updatedAt}::text` });
  if (!draft) return { error: "El documento cambió o fue firmado. Recarga antes de continuar." };
  const refresh = () => { revalidatePath(`/clients/${record.clientId}`); revalidatePath(`/clients/${record.clientId}/forms/${record.id}`); };
  if (!isR2Configured()) {
    refresh();
    return { success: true, formId: record.id, version: draft.version, warning: signing ? "Las respuestas se guardaron como borrador. Configura el almacenamiento para firmar." : "Borrador guardado. PDF no disponible hasta configurar almacenamiento." };
  }
  let ip: string | null = null;
  if (signing) { const h = await headers(); ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null; }
  const signatures: DocumentSignature[] = signatureInputs.map((s) => ({ role: s.role, name: s.name.trim(), document: s.document.trim(), dataUrl: s.signatureDataUrl, signedAt: now.toISOString(), ip, capturedBy: member.userId }));
  let pdfKey: string;
  try {
    pdfKey = await generateAndStorePdf({ tenantId: member.tenantId, tenantName: tenant.name, logoUrl: branding?.logoUrl ?? null, templateName: snapshot.name, templateDescription: snapshot.description, schema, values, clientId: record.clientId, clientName: snapshot.clientName, signatures, isDraft: !signing });
  } catch (err) {
    console.error("[forms] no se pudo generar el PDF:", err);
    refresh();
    return { success: true, formId: record.id, version: draft.version, warning: "Respuestas guardadas como borrador. No se pudo generar el PDF; vuelve a intentar la firma." };
  }
  const [saved] = await db.update(clientForms).set({ files: { ...existingFiles, documentSnapshot: snapshot, pdf: pdfKey, ...(signing ? { signatures } : {}) }, signatureUrl: pdfKey, status: signing ? "signed" : "draft", submittedAt: signing ? now : record.submittedAt, signedAt: signing ? now : null, updatedBy: member.userId, updatedAt: new Date(Math.max(Date.now(), now.getTime() + 1)) })
    .where(and(eq(clientForms.id, record.id), eq(clientForms.tenantId, member.tenantId), eq(clientForms.status, "draft"), sql`${clientForms.updatedAt}::text = ${draft.version}`))
    .returning({ version: sql<string>`${clientForms.updatedAt}::text` });
  refresh();
  if (!saved) return { error: "El documento cambió durante la generación del PDF. Recarga para ver la versión vigente." };
  return { success: true, formId: record.id, version: saved.version };
}

/** Elimina un registro. Los objetos en R2 quedan huérfanos a propósito
 *  (trazabilidad clínica); se limpian con un job aparte si hace falta. */
export async function deleteClinicalRecord(
  formId: string,
): Promise<ActionResult> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  // Borrar historia clínica es sensible: solo dueño o admin.
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  const record = await db.query.clientForms.findFirst({
    where: and(eq(clientForms.id, formId), eq(clientForms.tenantId, member.tenantId)),
    columns: { id: true, clientId: true, status: true },
  });
  if (!record) return { error: "Registro no encontrado." };

  if (record.status !== "draft") return { error: "No se puede eliminar un documento firmado." };

  const deleted = await db
    .delete(clientForms)
    .where(and(eq(clientForms.id, formId), eq(clientForms.tenantId, member.tenantId), eq(clientForms.status, "draft"))).returning({ id: clientForms.id });
  if (!deleted.length) return { error: "El documento fue firmado; no se eliminó." };

  revalidatePath(`/clients/${record.clientId}`);
  return { success: true };
}
