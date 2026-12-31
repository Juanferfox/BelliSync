import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FormTemplatePreview, type PreviewLabels } from "@/app/(tenant)/settings/forms/form-template-preview";
import { BUILTIN_TEMPLATES } from "@/lib/clinical-templates";
import type { AnyFormSchema } from "@/lib/form-schema";

const labels: PreviewLabels = {
  title: "Vista previa", notice: "Los datos no se guardan.", signatures: "Firmas requeridas",
  signatureRoles: { client: "Firma cliente", professional: "Firma profesional", guardian: "Firma acudiente", supervisor: "Firma supervisor" },
};
const render = (schema: AnyFormSchema) => renderToStaticMarkup(createElement(FormTemplatePreview, {
  template: { name: "Plantilla de prueba", description: "Descripción de prueba", schema }, labels,
}));

describe("vista previa de plantillas", () => {
  it.each(BUILTIN_TEMPLATES)("muestra todas las secciones de $name sin bloquear por obligatorios", ({ schema }) => {
    const html = render(schema);
    const headings = [...html.matchAll(/<h3\b[^>]*>(.*?)<\/h3>/g)].map((match) => match[1]);
    for (const section of schema.sections) {
      if (section.description || section.fields.some((field) => !field.showWhen)) {
        const escapedTitle = renderToStaticMarkup(createElement("span", null, section.title)).replace(/^<span>|<\/span>$/g, "");
        expect(headings).toContain(escapedTitle);
      }
    }
    expect(html).not.toContain("<progress");
    expect(html).not.toContain("<form");
    expect(html).not.toContain('type="submit"');
    expect(html).not.toContain("<canvas");
  });

  it("normaliza plantillas antiguas y muestra campos y firma sin capturar datos", () => {
    const html = render({ properties: { notes: { type: "string", title: "Antecedentes antiguos", format: "textarea" } }, required: ["notes"] });
    expect(html).toContain("Antecedentes antiguos");
    expect(html).toContain("<textarea");
    expect(html).toContain("Firma cliente");
    expect(html).not.toContain("<canvas");
  });

  it("mantiene vacías las precargas y bloquea la subida real de fotos", () => {
    const html = render({ version: 2, requiresSignature: true, signatureRoles: ["client", "professional"], sections: [{
      id: "test", title: "Registro de prueba", fields: [
        { type: "text", key: "name", label: "Nombre cliente", prefill: "client.name" },
        { type: "photos", key: "photos", label: "Fotos clínicas" },
      ],
    }] });
    const inputs = html.match(/<input\b[^>]*>/g) ?? [];
    const photos = inputs.find((input) => input.includes('type="file"'));
    expect(photos).toContain('disabled=""');
    expect(inputs.find((input) => input.includes('id="f-name"'))).toContain('value=""');
    expect(html).toContain("Firma cliente");
    expect(html).toContain("Firma profesional");
  });

  it("muestra roles de firma explícitos aunque requiresSignature esté ausente", () => {
    const html = render({ version: 2, signatureRoles: ["professional"], sections: [] });
    expect(html).toContain("Firma profesional");
    expect(html).not.toContain("Firma cliente");
    expect(html).not.toContain("<canvas");
  });
});
