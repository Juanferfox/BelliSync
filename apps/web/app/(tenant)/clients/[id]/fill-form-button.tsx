"use client";

import { useRef, useState } from "react";
import { Button, Dialog } from "@/lib/primereact";
import { startClinicalRecord } from "./forms/actions";

export function FillFormButton({
  clientId,
  templates,
  labels,
}: {
  clientId: string;
  templates: { id: string; name: string; description: string | null }[];
  labels: {
    trigger: string;
    dialogTitle: string;
    empty: string;
    cancel: string;
    openError: string;
  };
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opening = useRef(false);

  async function openTemplate(templateId: string) {
    if (opening.current) return;
    opening.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await startClinicalRecord(clientId, templateId);
      if ("error" in result) {
        setError(result.error);
      } else {
        // Una navegación real conserva el host y la sesión del navegador;
        // no usa el seguimiento interno de redirect de una Server Action.
        window.location.assign(`/clients/${encodeURIComponent(clientId)}/forms/${encodeURIComponent(result.formId)}`);
        return;
      }
    } catch {
      setError(labels.openError);
    }
    opening.current = false;
    setPending(false);
  }

  return (
    <>
      <Button
        icon="pi pi-plus"
        label={labels.trigger}
        onClick={() => { setError(null); setOpen(true); }}
        disabled={templates.length === 0}
      />

      <Dialog
        header={labels.dialogTitle}
        visible={open}
        onHide={() => { if (!opening.current) setOpen(false); }}
        style={{ width: "480px", maxWidth: "95vw" }}
        pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
      >
        {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
        {templates.length === 0 ? (
          <p className="m-0 text-sm text-color-secondary">{labels.empty}</p>
        ) : (
          <div className="flex flex-column gap-2" aria-busy={pending}>
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={pending}
                onClick={() => void openTemplate(t.id)}
                className="block w-full cursor-pointer rounded-xl border border-border bg-card px-3 py-3 text-left transition-colors hover:border-primary"
              >
                <p className="m-0 font-bold text-foreground">{t.name}</p>
                {t.description && (
                  <p className="m-0 mt-0.5 text-xs text-color-secondary">{t.description}</p>
                )}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <Button type="button" text label={labels.cancel} disabled={pending} onClick={() => setOpen(false)} />
        </div>
      </Dialog>
    </>
  );
}
