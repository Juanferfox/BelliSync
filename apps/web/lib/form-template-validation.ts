import { z } from "zod";
import type { FormSchemaV2 } from "@/lib/form-schema";

const forbidden = new Set(["__proto__", "prototype", "constructor"]);
const safeKey = z.string().trim().min(1).max(100)
  .regex(/^[a-zA-Z0-9_-]+$/, "Usa letras, números, guion o guion bajo en los identificadores")
  .refine((value) => !forbidden.has(value), "Identificador reservado");
const label = z.string().trim().min(1).max(500);
const options = z.array(label).min(1).max(100)
  .refine((values) => new Set(values).size === values.length, "Opciones repetidas");
const base = z.object({
  key: safeKey,
  label,
  required: z.boolean().optional(),
  width: z.enum(["half", "full"]).optional(),
  help: z.string().max(3000).optional(),
  prefill: z.enum(["client.name", "client.document", "client.dob", "client.age", "client.phone", "client.email", "client.address", "today"]).optional(),
  showWhen: z.object({ field: safeKey, equals: z.union([z.string().max(5000), z.number().finite(), z.boolean()]) }).strict().optional(),
});
const scalar = base.extend({
  type: z.enum(["text", "textarea", "number", "date", "time", "email", "phone"]),
  placeholder: z.string().max(500).optional(),
  computed: z.object({ formula: z.literal("imc"), from: z.tuple([safeKey, safeKey]) }).strict().optional(),
  format: z.literal("money").optional(),
}).strict();
const field = z.union([
  scalar,
  base.extend({ type: z.literal("select"), options }).strict(),
  base.extend({ type: z.literal("boolean") }).strict(),
  base.extend({ type: z.literal("checkgroup"), options }).strict(),
  base.extend({ type: z.literal("yesno"), rows: options }).strict(),
  base.extend({ type: z.literal("table"), columns: z.array(z.object({
    key: safeKey, label, type: z.enum(["text", "number", "date"]).optional(), format: z.literal("money").optional(),
  }).strict()).min(1).max(20), minRows: z.number().int().min(0).max(200).optional() }).strict(),
  base.extend({ type: z.literal("photos"), max: z.number().int().min(1).max(24).optional() }).strict(),
]);
const schemaParser = z.object({
  version: z.literal(2),
  revision: z.number().int().min(1).max(1_000_000).optional(),
  requiresSignature: z.boolean().optional(),
  signatureRoles: z.array(z.enum(["client", "professional", "guardian", "supervisor"])).min(1).max(4)
    .refine((roles) => new Set(roles).size === roles.length, "Firmantes repetidos").optional(),
  sections: z.array(z.object({
    id: safeKey, title: label, description: z.string().max(30000).optional(),
    respondent: z.enum(["client", "professional", "reception"]).optional(),
    reusable: z.boolean().optional(),
    fields: z.array(field).max(100),
  }).strict()).min(1).max(30),
}).strict();
const templateParser = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().max(5000).default(""),
  appliesTo: z.enum(["client", "booking", "intake"]),
  schema: schemaParser,
}).strict();

export type ParsedFormTemplate = {
  name: string;
  description: string;
  appliesTo: "client" | "booking" | "intake";
  schema: FormSchemaV2;
};

/** Única frontera para guardar plantillas. Nunca acepta JSON arbitrario. */
export function parseFormTemplate(input: unknown):
  | { success: true; data: ParsedFormTemplate }
  | { success: false; error: string } {
  const result = templateParser.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    return { success: false, error: issue ? `Plantilla inválida (${issue.path.join(".")}): ${issue.message}` : "Plantilla inválida." };
  }
  const schema = result.data.schema as FormSchemaV2;
  const sectionIds = new Set<string>();
  const previous = new Map<string, FormSchemaV2["sections"][number]["fields"][number]>();
  let count = 0;
  const fail = (error: string) => ({ success: false as const, error });
  if (schema.signatureRoles && schema.requiresSignature === false) return fail("Los firmantes requieren un formulario con firma.");
  for (const section of schema.sections) {
    if (section.reusable && (section.respondent !== "client" || schema.requiresSignature === true)) {
      return fail("Solo las secciones del cliente en fichas sin firma pueden reutilizar respuestas con confirmación.");
    }
    if (sectionIds.has(section.id)) return fail("Los identificadores de sección deben ser únicos.");
    sectionIds.add(section.id);
    for (const current of section.fields) {
      if (++count > 300) return fail("La plantilla admite hasta 300 campos.");
      if (previous.has(current.key)) return fail(`Campo repetido: ${current.key}.`);
      if (current.showWhen) {
        const source = previous.get(current.showWhen.field);
        if (!source || source.showWhen || ("computed" in source && source.computed) ||
          ["checkgroup", "yesno", "table", "photos"].includes(source.type)) {
          return fail(`La condición de ${current.label} debe usar un campo simple anterior sin condiciones.`);
        }
        const expectedType = source.type === "number" ? "number" : source.type === "boolean" ? "boolean" : "string";
        if (typeof current.showWhen.equals !== expectedType ||
          (source.type === "select" && !source.options.includes(current.showWhen.equals as string))) {
          return fail(`La condición de ${current.label} no coincide con el tipo u opciones del campo origen.`);
        }
      }
      if (current.prefill) {
        const types: Record<string, string[]> = {
          "client.name": ["text", "textarea"], "client.document": ["text"],
          "client.dob": ["date"], "client.age": ["number"],
          "client.phone": ["phone", "text"], "client.email": ["email", "text"],
          "client.address": ["text", "textarea"], today: ["date"],
        };
        if (!types[current.prefill]?.includes(current.type)) return fail(`Precarga incompatible en ${current.label}.`);
        if ("computed" in current && current.computed) return fail("Un campo calculado no puede tener precarga.");
      }
      if ("computed" in current && current.computed) {
        if (current.type !== "number" || current.computed.from[0] === current.computed.from[1] ||
          current.computed.from.some((key) => previous.get(key)?.type !== "number")) {
          return fail(`El IMC de ${current.label} necesita dos campos numéricos anteriores.`);
        }
      }
      if (current.type === "table" && new Set(current.columns.map((col) => col.key)).size !== current.columns.length) {
        return fail(`Columnas repetidas en ${current.label}.`);
      }
      previous.set(current.key, current);
    }
  }
  return { success: true, data: { ...result.data, schema } };
}
