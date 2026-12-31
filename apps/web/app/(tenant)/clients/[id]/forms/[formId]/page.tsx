import { notFound } from "next/navigation";
import Link from "next/link";
import { db, clients, clientForms, formTemplates, tenants, bookings } from "@vitalsync/db";
import { and, eq, ne, desc, sql } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
import { requireMembership } from "@/lib/require-membership";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { PageMain, PageHeader, PageContainer } from "@/components/prime/form-layout";
import { normalizeSchema, type AnyFormSchema, type FormValues } from "@/lib/form-schema";
import { prefillValues, withPrefill } from "@/lib/form-prefill";
import { formLocalDate, readDocumentSnapshot, reusableSections } from "@/lib/form-document";
import { RecordEditor } from "./record-editor";

export default async function ClinicalRecordPage({
  params,
}: {
  params: Promise<{ id: string; formId: string }>;
}) {
  const { id, formId } = await params;
  const ctx = await requireFeature("forms");
  if (!ctx) return null;
  const t = getT(await getLocale());
  // `requireFeature` no expone el rol; lo necesitamos para el botón de borrar.
  const member = await requireMembership();

  const [client, record, tenant] = await Promise.all([
    db.query.clients.findFirst({
      where: and(eq(clients.id, id), eq(clients.tenantId, ctx.tenantId)),
      // Estos campos alimentan la precarga del formulario.
      columns: {
        id: true,
        name: true,
        documentId: true,
        dob: true,
        phone: true,
        email: true,
        address: true,
      },
    }),
    db.query.clientForms.findFirst({
      where: and(eq(clientForms.id, formId), eq(clientForms.tenantId, ctx.tenantId), eq(clientForms.clientId, id)),
      extras: { versionToken: sql<string>`${clientForms.updatedAt}::text`.as("version_token") },
    }),
    db.query.tenants.findFirst({ where: eq(tenants.id, ctx.tenantId), columns: { settings: true } }),
  ]);
  if (!client || !record || record.clientId !== client.id) return notFound();

  const template = await db.query.formTemplates.findFirst({
    where: and(
      eq(formTemplates.id, record.templateId),
      eq(formTemplates.tenantId, ctx.tenantId),
    ),
  });
  if (!template) return notFound();

  let snapshot;
  try { snapshot = readDocumentSnapshot(record.files); } catch { return notFound(); }
  const schema = snapshot?.schema ?? normalizeSchema(template.schema as AnyFormSchema, template.name);
  const signed = record.status === "signed";

  // Lo que ya sabemos del cliente no se vuelve a escribir a mano. Solo rellena
  // huecos: cualquier valor ya guardado en la historia manda sobre la precarga.
  let businessTimeZone = typeof tenant?.settings?.timezone === "string" ? tenant.settings.timezone : "America/Bogota";
  if (record.bookingId) {
    const booking = await db.query.bookings.findFirst({ where: and(eq(bookings.id, record.bookingId), eq(bookings.tenantId, ctx.tenantId), eq(bookings.clientId, id)), with: { location: { columns: { timezone: true } } } });
    businessTimeZone = booking?.location?.timezone ?? businessTimeZone;
  }
  const values = signed ? (record.data ?? {}) as FormValues : withPrefill(
    (record.data ?? {}) as FormValues,
    prefillValues(schema, {
      name: client.name,
      documentId: client.documentId,
      dob: client.dob,
      phone: client.phone,
      email: client.email,
      address: client.address,
    }, { today: formLocalDate(businessTimeZone) }),
  );

  let priorReview = null;
  if (!signed && !schema.requiresSignature && !schema.signatureRoles?.length) {
    const previous = await db.query.clientForms.findFirst({ where: and(eq(clientForms.tenantId, ctx.tenantId), eq(clientForms.clientId, id), eq(clientForms.templateId, record.templateId), ne(clientForms.id, record.id)), orderBy: desc(clientForms.createdAt) });
    if (previous) {
      try {
        const priorSnapshot = readDocumentSnapshot(previous.files);
        const sections = priorSnapshot ? reusableSections(schema, priorSnapshot.schema, (previous.data ?? {}) as FormValues, (record.data ?? {}) as FormValues) : [];
        if (sections.length) priorReview = { recordId: previous.id, sections };
      } catch { /* Una copia anterior inválida no se reutiliza. */ }
    }
  }

  return (
    <PageMain>
      <PageContainer className="max-w-4xl">
        <div className="mb-2">
          <Link
            href={`/clients/${client.id}`}
            className="text-sm font-medium text-primary no-underline"
          >
            ← {t("common.back")}
          </Link>
        </div>

        <PageHeader
          title={snapshot?.name ?? record.title ?? template.name}
          subtitle={`${t("forms.filling-for")} ${client.name}`}
        />

        <div className="mt-6">
          {snapshot?.description && <p className="mb-4 whitespace-pre-wrap text-sm text-color-secondary">{snapshot.description}</p>}
          <RecordEditor
            priorReview={priorReview}
            formId={record.id}
            version={record.versionToken}
            actorRole={member?.role ?? ""}
            clientName={snapshot?.clientName ?? client.name}
            clientDocument={snapshot?.clientDocument ?? client.documentId ?? ""}
            clientId={client.id}
            schema={schema}
            initialValues={values}
            signed={signed}
            hasPdf={!!record.signatureUrl}
            updatedAt={record.updatedAt?.toISOString() ?? null}
            canDelete={!signed && ["owner", "admin"].includes(member?.role ?? "")}
            labels={{
              saveDraft: t("forms.save-draft"),
              save: t("common.save"),
              saving: t("forms.saving"),
              signAndClose: t("forms.sign-and-close"),
              signedNotice: t("forms.signed-notice"),
              downloadPdf: t("forms.download-pdf"),
              signature: t("forms.signature"),
              signatureHint: t("forms.signature-hint"),
              clearSignature: t("forms.signature-clear"),
              needSignature: t("forms.need-signature"),
              confirmSign: t("forms.confirm-sign"),
              confirmSignBody: t("forms.confirm-sign-body"),
              cancel: t("common.cancel"),
              saved: t("forms.saved-ok"),
              lastSaved: t("forms.last-saved"),
              privacy: t("forms.privacy-note"),
              delete: t("common.delete"),
              confirmDelete: t("forms.confirm-delete"),
            }}
          />
        </div>
      </PageContainer>
    </PageMain>
  );
}
