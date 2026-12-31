"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Dialog, InputText, Message } from "@/lib/primereact";
import { SectionCard } from "@/components/prime/form-layout";
import { FormRendererV2 } from "@/components/forms/form-renderer-v2";
import { copyConfirmedValues } from "@/lib/form-review";
import { SignaturePad } from "@/components/signature-pad";
import { initialValues, type FormSchemaV2, type FormValues } from "@/lib/form-schema";
import type { ReusableSection, SignatureInput, SignatureRole } from "@/lib/form-document";
import { deleteClinicalRecord, saveClinicalRecord } from "../actions";

/**
 * Editor de una historia clínica. Mientras está en borrador se puede guardar
 * cuantas veces haga falta (el tratamiento dura semanas); al firmar queda
 * cerrada y en solo lectura.
 */
export function RecordEditor({
  formId,
  priorReview,
  version,
  actorRole,
  clientName,
  clientDocument,
  clientId,
  schema,
  initialValues: saved,
  signed,
  hasPdf,
  updatedAt,
  canDelete,
  labels,
}: {
  formId: string;
  priorReview: { recordId: string; sections: ReusableSection[] } | null;
  version: string;
  actorRole: string;
  clientName: string;
  clientDocument: string;
  clientId: string;
  schema: FormSchemaV2;
  initialValues: FormValues;
  signed: boolean;
  hasPdf: boolean;
  updatedAt: string | null;
  canDelete: boolean;
  labels: {
    saveDraft: string;
    save: string;
    saving: string;
    signAndClose: string;
    signedNotice: string;
    downloadPdf: string;
    signature: string;
    signatureHint: string;
    clearSignature: string;
    needSignature: string;
    confirmSign: string;
    confirmSignBody: string;
    cancel: string;
    saved: string;
    lastSaved: string;
    privacy: string;
    delete: string;
    confirmDelete: string;
  };
}) {
  const router = useRouter();
  const [values, setValues] = useState<FormValues>(() => ({
    ...initialValues(schema),
    ...saved,
  }));
  const editedKeys = useRef(new Set<string>());
  const updateValues = (next: FormValues) => { for (const key of Object.keys(next)) if (JSON.stringify(next[key]) !== JSON.stringify(values[key])) editedKeys.current.add(key); setValues(next); };
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [okMessage, setOkMessage] = useState<string | null>(null);
  const [signOpen, setSignOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewConfirmed, setReviewConfirmed] = useState<string[]>([]);
  const [copiedSections, setCopiedSections] = useState<string[]>([]);
  const [currentVersion, setCurrentVersion] = useState(version);
  const roles: SignatureRole[] = [...new Set(schema.signatureRoles?.length ? schema.signatureRoles : schema.requiresSignature ? ["client" as const] : [])];
  const roleLabels: Record<SignatureRole, string> = { client: "Cliente", professional: "Profesional", guardian: "Representante", supervisor: "Supervisor" };
  const [signatures, setSignatures] = useState<Record<string, SignatureInput>>({});
  const updateSignature = (role: SignatureRole, patch: Partial<SignatureInput>) => setSignatures((current) => ({ ...current, [role]: { role, name: role === "client" ? clientName : "", document: role === "client" ? clientDocument : "", signatureDataUrl: "", ...current[role], ...patch } }));

  const run = (payload: Parameters<typeof saveClinicalRecord>[0], onDone?: () => void) => {
    setError(null);
    setOkMessage(null);
    startTransition(async () => {
      const res = await saveClinicalRecord({ ...payload, ...(priorReview && copiedSections.length ? { reviewedFrom: { recordId: priorReview.recordId, sectionIds: copiedSections } } : {}) });
      if ("error" in res) {
        setError(res.error);
        return;
      }
      setCurrentVersion(res.version);
      if (!res.warning) onDone?.();
      setSignatures({});
      setOkMessage(res.warning ?? labels.saved);
      router.refresh();
    });
  };

  // Las historias clínicas no se firman: son documentos vivos que se editan
  // sesión a sesión. Solo los consentimientos (v1) se cierran con firma.
  const requiresSignature = roles.length > 0;
  const locked = signed;

  const saveDraft = () => run({ formId, values, expectedVersion: currentVersion });

  const signAndClose = () => {
    if (roles.some((role) => !signatures[role]?.signatureDataUrl)) {
      setError(labels.needSignature);
      return;
    }
    run({ formId, values, expectedVersion: currentVersion, sign: { signatures: roles.map((role) => signatures[role]!) } }, () => {
      setSignOpen(false);
      router.push(`/clients/${clientId}`);
    });
  };

  return (
    <div className="flex flex-column gap-4">
      {locked && <Message severity="info" text={labels.signedNotice} className="w-full justify-content-start" />}
      {error && <Message severity="error" text={error} className="w-full justify-content-start" />}
      {okMessage && <Message severity="success" text={okMessage} className="w-full justify-content-start" />}

      {!locked && priorReview && !copiedSections.length && <div className="rounded-xl border p-3">
        <p className="m-0 mb-2 font-medium">¿Cambió algo desde tu última visita?</p>
        <p className="text-sm">Revisa tus antecedentes anteriores. Solo se copiarán si confirmas que siguen vigentes.</p>
        <Button type="button" outlined label="Revisar respuestas anteriores" onClick={() => setReviewOpen(true)} />
      </div>}
      <SectionCard>
        <FormRendererV2
          schema={schema}
          values={values}
          onChange={updateValues}
          disabled={locked || pending}
          progressive={!locked}
          actorRole={actorRole}
        />
      </SectionCard>

      <p className="m-0 text-xs text-color-secondary">{labels.privacy}</p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-color-secondary">
            {updatedAt ? `${labels.lastSaved} ${new Date(updatedAt).toLocaleString("es-CO")}` : ""}
          </span>
          {canDelete && (
            <Button
              type="button"
              text
              size="small"
              severity="danger"
              icon="pi pi-trash"
              label={labels.delete}
              disabled={pending}
              onClick={() => {
                if (!window.confirm(labels.confirmDelete)) return;
                setError(null);
                startTransition(async () => {
                  const res = await deleteClinicalRecord(formId);
                  if ("error" in res) {
                    setError(res.error);
                    return;
                  }
                  router.push(`/clients/${clientId}`);
                });
              }}
            />
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {hasPdf && (
            <a
              href={`/api/forms/${formId}/view`}
              target="_blank"
              rel="noopener noreferrer"
              className="no-underline"
            >
              <Button type="button" outlined icon="pi pi-file-pdf" label={labels.downloadPdf} />
            </a>
          )}

          {!locked && (
            <>
              <Button
                type="button"
                outlined={requiresSignature}
                icon="pi pi-save"
                loading={pending}
                disabled={pending}
                label={pending ? labels.saving : requiresSignature ? labels.saveDraft : labels.save}
                onClick={saveDraft}
              />
              {requiresSignature && (
                <Button
                  type="button"
                  icon="pi pi-check"
                  disabled={pending}
                  label={labels.signAndClose}
                  onClick={() => { setSignatures({}); setSignOpen(true); }}
                />
              )}
            </>
          )}
        </div>
      </div>

      <Dialog header="Revisar antecedentes anteriores" visible={reviewOpen} onHide={() => setReviewOpen(false)} style={{ width: "640px", maxWidth: "95vw" }}>
        <p className="text-sm">Si algo cambió, cierra esta ventana y completa los datos actuales. La información clínica requiere tu confirmación.</p>
        {priorReview?.sections.map((section) => <section key={section.id} className="mb-4">
          <h3 className="text-base">{section.title}</h3>
          <dl>{section.items.map((item) => <div key={item.label}><dt className="font-medium">{item.label}</dt><dd className="ml-0 mb-2 text-sm">{item.value}</dd></div>)}</dl>
          <label className="text-sm flex gap-2"><input type="checkbox" checked={reviewConfirmed.includes(section.id)} onChange={(e) => setReviewConfirmed((ids) => e.target.checked ? [...ids, section.id] : ids.filter((id) => id !== section.id))} />Confirmo que estas respuestas siguen vigentes</label>
        </section>)}
        <Button type="button" label="Copiar secciones confirmadas" disabled={!reviewConfirmed.length} onClick={() => {
          setValues((current) => { let next = { ...current }; for (const section of priorReview?.sections ?? []) if (reviewConfirmed.includes(section.id)) next = copyConfirmedValues(next, saved, editedKeys.current, section.values); return next; });
          setCopiedSections(reviewConfirmed); setReviewOpen(false);
        }} />
      </Dialog>
      <Dialog
        header={labels.confirmSign}
        visible={signOpen}
        onHide={() => setSignOpen(false)}
        style={{ width: "560px", maxWidth: "95vw" }}
        pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
      >
        <p className="m-0 mb-3 text-sm text-color-secondary">{labels.confirmSignBody}</p>

        <p className="text-sm">Cada firmante debe revisar el documento y dibujar su firma ahora. Al cerrar, las respuestas y el documento quedan bloqueados.</p>
        {roles.map((role) => <div key={role} className="mb-4">
          <p className="m-0 mb-2 font-bold">{roleLabels[role]} *</p>
          <label className="block mb-2 text-sm">Nombre completo
            <InputText className="w-full" value={signatures[role]?.name ?? (role === "client" ? clientName : "")} onChange={(e) => updateSignature(role, { name: e.target.value })} />
          </label>
          <label className="block mb-2 text-sm">Documento / identificación profesional
            <InputText className="w-full" value={signatures[role]?.document ?? (role === "client" ? clientDocument : "")} onChange={(e) => updateSignature(role, { document: e.target.value })} />
          </label>
          {(actorRole === "reception" && ["professional", "supervisor"].includes(role)) ? <Message severity="info" text="Un profesional debe ingresar para completar esta firma." /> : <SignaturePad value={signatures[role]?.signatureDataUrl || null} onChange={(dataUrl) => updateSignature(role, { signatureDataUrl: dataUrl ?? "" })} labels={{ hint: labels.signatureHint, clear: labels.clearSignature }} />}
        </div>)}

        {error && <p className="mt-3 mb-0 text-sm text-red-600">{error}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" text label={labels.cancel} disabled={pending} onClick={() => setSignOpen(false)} />
          <Button
            type="button"
            icon="pi pi-check"
            loading={pending}
            disabled={pending}
            label={pending ? labels.saving : labels.signAndClose}
            onClick={signAndClose}
          />
        </div>
      </Dialog>
    </div>
  );
}
