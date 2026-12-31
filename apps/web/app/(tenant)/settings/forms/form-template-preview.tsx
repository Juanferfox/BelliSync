"use client";

import { useState } from "react";
import { FormRendererV2 } from "@/components/forms/form-renderer-v2";
import { normalizeSchema, type AnyFormSchema, type FormValues } from "@/lib/form-schema";

export type PreviewLabels = {
  title: string;
  notice: string;
  signatures: string;
  signatureRoles: Record<"client" | "professional" | "guardian" | "supervisor", string>;
};

export function FormTemplatePreview({ template, labels }: {
  template: { name: string; description: string | null; schema: AnyFormSchema };
  labels: PreviewLabels;
}) {
  // Esta instancia sólo conserva respuestas en memoria y se desmonta al cerrar.
  const [values, setValues] = useState<FormValues>({});
  const schema = normalizeSchema(template.schema);
  const signatureRoles = schema.signatureRoles?.length ? schema.signatureRoles : ["client" as const];

  return (
    <div className="flex flex-column gap-4">
      <p className="m-0 text-color-secondary" role="status">{labels.notice}</p>
      {template.description && <p className="m-0 whitespace-pre-wrap">{template.description}</p>}
      <FormRendererV2 schema={schema} values={values} onChange={setValues} progressive={false} preview />
      {(schema.requiresSignature || !!schema.signatureRoles?.length) && <section>
        <h3 className="text-base font-bold">{labels.signatures}</h3>
        <div className="grid! grid-cols-1! gap-3 md:grid-cols-2!">
          {signatureRoles.map((role) => <div key={role} className="border-1 border-round border-border p-4 text-color-secondary">{labels.signatureRoles[role]}</div>)}
        </div>
      </section>}
    </div>
  );
}
