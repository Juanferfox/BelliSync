import { describe, expect, it } from "vitest";
import { isFieldVisible, sanitizeValues, validateRequired, visibleFields, type Field, type FormSchemaV2 } from "@/lib/form-schema";
import { parseFormTemplate } from "@/lib/form-template-validation";
import { buildPdfSections, renderFormPdf } from "@/lib/forms-pdf";
import { BUILTIN_TEMPLATES } from "@/lib/clinical-templates";

const schema: FormSchemaV2 = {
  version: 2,
  sections: [{ id: "health", title: "Salud", description: "Riesgos completos.\nAlternativas y cuidados posteriores.", fields: [
    { key: "allergy", label: "¿Tiene alergias?", type: "boolean" },
    { key: "detail", label: "Detalle", type: "textarea", required: true, showWhen: { field: "allergy", equals: true } },
  ] }],
};
const template = (s: FormSchemaV2 = schema) => ({ name: "Ficha", description: "Valoración", appliesTo: "client", schema: s });
const withFields = (fields: Field[]): FormSchemaV2 => ({ version: 2, sections: [{ id: "s", title: "Datos", fields }] });

describe("visibilidad y saneamiento", () => {
  it("rechaza respuestas obligatorias con solo espacios sin alterar texto válido", () => {
    expect(validateRequired(schema, { allergy: true, detail: " \n\t " })).toEqual(["Detalle"]);
    expect(validateRequired(schema, { allergy: true, detail: "  Alergia descrita  " })).toEqual([]);
    expect(sanitizeValues(schema, { allergy: true, detail: "  Alergia descrita  " }).detail).toBe("  Alergia descrita  ");
  });
  it("omite respuestas antiguas y required de campos ocultos", () => {
    expect(sanitizeValues(schema, { allergy: false, detail: "Dato antiguo", unknown: "injection" })).toEqual({ allergy: false });
    expect(validateRequired(schema, { allergy: false })).toEqual([]);
    expect(validateRequired(schema, { allergy: true })).toEqual(["Detalle"]);
    expect(visibleFields(schema, { allergy: false, detail: "antiguo" }).map((f) => f.key)).toEqual(["allergy"]);
    expect(isFieldVisible(schema.sections[0].fields[1], { allergy: true })).toBe(true);
  });
  it("resuelve las condiciones contra valores saneados y no contra strings truthy", () => {
    expect(sanitizeValues(schema, { allergy: "true", detail: "Oculto" })).toEqual({ allergy: false });
    const numberSchema = withFields([
      { key: "age", label: "Edad", type: "number" },
      { key: "guardian", label: "Acudiente", type: "text", showWhen: { field: "age", equals: 17 } },
    ]);
    expect(sanitizeValues(numberSchema, { age: "17", guardian: "Ana" })).toEqual({ age: 17, guardian: "Ana" });
    expect(sanitizeValues(numberSchema, { age: true, guardian: "Ana" })).toEqual({ age: "" });
  });
  it("no permite que respuestas ocultas activen cascadas aunque llegue un schema antiguo", () => {
    const cascade = withFields([
      { key: "active", label: "Activo", type: "boolean" },
      { key: "middle", label: "Medio", type: "boolean", showWhen: { field: "active", equals: true } },
      { key: "last", label: "Final", type: "text", required: true, showWhen: { field: "middle", equals: true } },
    ]);
    const raw = { active: false, middle: true, last: "Antiguo" };
    expect(sanitizeValues(cascade, raw)).toEqual({ active: false });
    expect(visibleFields(cascade, raw).map((f) => f.key)).toEqual(["active"]);
    expect(validateRequired(cascade, raw)).toEqual([]);
  });
});

describe("frontera de plantillas", () => {
  it("acepta estructura válida sin perder metadata", () => {
    const parsed = parseFormTemplate(template({ ...schema, revision: 3, requiresSignature: true, signatureRoles: ["client", "professional"] }));
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.schema.revision).toBe(3);
  });
  it("mantiene compatibles los formatos de catálogo v2", () => {
    for (const builtin of BUILTIN_TEMPLATES) {
      if ("version" in builtin.schema) expect(parseFormTemplate({ ...template(builtin.schema), name: builtin.name }).success, builtin.name).toBe(true);
    }
  });
  it.each(["__proto__", "constructor", "prototype"])("rechaza la clave reservada %s", (key) => {
    expect(parseFormTemplate(template(withFields([{ key, label: "Peligro", type: "text" }]))).success).toBe(false);
  });
  it("rechaza claves duplicadas y tipos desconocidos", () => {
    expect(parseFormTemplate(template(withFields([{ key: "x", label: "X", type: "text" }, { key: "x", label: "X", type: "text" }]))).success).toBe(false);
    expect(parseFormTemplate({ ...template(), schema: { version: 2, sections: [{ id: "s", title: "S", fields: [{ key: "x", label: "X", type: "html" }] }] } }).success).toBe(false);
  });
  it("rechaza condiciones adelantadas, encadenadas o incompatibles", () => {
    expect(parseFormTemplate(template(withFields([...schema.sections[0].fields].reverse()))).success).toBe(false);
    expect(parseFormTemplate(template(withFields([
      ...schema.sections[0].fields,
      { key: "third", label: "Tercero", type: "text", showWhen: { field: "detail", equals: "yes" } },
    ]))).success).toBe(false);
    expect(parseFormTemplate(template(withFields([
      schema.sections[0].fields[0],
      { key: "other", label: "Otro", type: "text", showWhen: { field: "allergy", equals: "true" } },
    ]))).success).toBe(false);
  });
  it("rechaza precargar autorizaciones o fuentes incompatibles", () => {
    expect(parseFormTemplate(template(withFields([{ key: "agree", label: "Autorizo", type: "boolean", prefill: "client.name" }]))).success).toBe(false);
    expect(parseFormTemplate(template(withFields([{ key: "age", label: "Edad", type: "number", prefill: "client.email" }]))).success).toBe(false);
  });
  it("valida opciones, columnas, roles y límites", () => {
    expect(parseFormTemplate(template(withFields([{ key: "s", label: "S", type: "select", options: ["a", "a"] }]))).success).toBe(false);
    expect(parseFormTemplate(template(withFields([{ key: "t", label: "T", type: "table", columns: [{ key: "a", label: "A" }, { key: "a", label: "A" }] }]))).success).toBe(false);
    expect(parseFormTemplate(template({ ...schema, signatureRoles: ["client", "client"] })).success).toBe(false);
    expect(parseFormTemplate(template(withFields([{ key: "p", label: "P", type: "photos", max: 1000 }]))).success).toBe(false);
  });
  it("reutiliza solo secciones del cliente fuera de consentimientos", () => {
    const reusable: FormSchemaV2 = { ...schema, sections: schema.sections.map((s) => ({ ...s, respondent: "client", reusable: true })) };
    expect(parseFormTemplate(template(reusable)).success).toBe(true);
    expect(parseFormTemplate(template({ ...reusable, requiresSignature: true })).success).toBe(false);
    expect(parseFormTemplate(template({ ...schema, sections: schema.sections.map((s) => ({ ...s, respondent: "professional", reusable: true })) })).success).toBe(false);
  });
});

describe("documento PDF", () => {
  it("preserva descripción íntegra y elimina respuestas ocultas", async () => {
    const sections = buildPdfSections(schema, { allergy: false, detail: "Texto oculto" });
    expect(sections[0].description).toBe(schema.sections[0].description);
    expect(sections[0].blocks).toEqual([{ kind: "fields", items: [{ label: "¿Tiene alergias?", value: "No", full: false }] }]);
    const pdf = await renderFormPdf({ tenantName: "Centro", documentTitle: "Consentimiento", clientName: "Ana", generatedAt: new Date("2026-11-07T12:00:00Z"), sections });
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    expect(pdf.length).toBeGreaterThan(1000);
  });
});
