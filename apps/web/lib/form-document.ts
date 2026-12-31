import { inflateSync } from "node:zlib";
import { parseFormTemplate } from "@/lib/form-template-validation";
import { normalizeSchema, sanitizeValues, type AnyFormSchema, type FormSchemaV2, type FormValues, type Field, type FieldValue } from "@/lib/form-schema";

export type SignatureRole = "client" | "professional" | "guardian" | "supervisor";
export type DocumentSignature = { role: SignatureRole; name: string; document: string; dataUrl: string; signedAt: string; ip: string | null; capturedBy: string };
export type SignatureInput = { role: SignatureRole; name: string; document: string; signatureDataUrl: string };
export type DocumentSnapshot = { version: 1; name: string; description: string | null; schema: FormSchemaV2; revision: number; capturedAt: string; templateUpdatedAt: string | null; clientName: string; clientDocument: string | null };

/** La copia es JSON independiente: editar el catálogo nunca altera el documento. */
export function createDocumentSnapshot(template: { name: string; description?: string | null; schema: unknown; updatedAt?: Date | null }, client: { name: string; documentId?: string | null }, now = new Date()): DocumentSnapshot {
  const schema = normalizeSchema(template.schema as AnyFormSchema, template.name);
  if (!parseFormTemplate({ name: "Snapshot", description: "", appliesTo: "client", schema }).success) throw new Error("La plantilla no tiene un esquema válido.");
  return JSON.parse(JSON.stringify({ version: 1, name: template.name, description: template.description ?? null, schema, revision: schema.revision ?? 1, capturedAt: now.toISOString(), templateUpdatedAt: template.updatedAt?.toISOString() ?? null, clientName: client.name, clientDocument: client.documentId ?? null }));
}

export function readDocumentSnapshot(files: unknown): DocumentSnapshot | null {
  const snapshot = (files as Record<string, unknown> | null)?.documentSnapshot;
  if (snapshot === undefined) return null;
  const s = snapshot as DocumentSnapshot | null;
  if (!s || s.version !== 1 || typeof s.name !== "string" || s.schema?.version !== 2 || !Array.isArray(s.schema.sections) || typeof s.clientName !== "string") throw new Error("La copia del documento no es válida.");
  if (!parseFormTemplate({ name: "Snapshot", description: "", appliesTo: "client", schema: s.schema }).success) throw new Error("El esquema de la copia no es válido.");
  return s;
}

export function requiredSignatureRoles(schema: FormSchemaV2): SignatureRole[] {
  return [...new Set(schema.signatureRoles?.length ? schema.signatureRoles : schema.requiresSignature ? ["client" as const] : [])];
}

export function valuesForRole(schema: FormSchemaV2, incoming: Record<string, unknown>, saved: FormValues, role: string, tenantId: string): FormValues {
  const merged = { ...incoming };
  if (role === "reception") {
    for (const section of schema.sections) {
      if (section.respondent !== "professional") continue;
      for (const field of section.fields) merged[field.key] = saved[field.key];
    }
  }
  const result = sanitizeValues(schema, merged, { allowPhotoKey: (key) => key.startsWith(`tenants/${tenantId}/`) });
  if (role === "reception") {
    for (const section of schema.sections) if (section.respondent === "professional") {
      for (const field of section.fields) {
        if (saved[field.key] !== undefined && JSON.stringify(result[field.key]) !== JSON.stringify(saved[field.key])) throw new Error("Este cambio afecta una respuesta profesional. Solicita al profesional actualizar el documento.");
      }
    }
  }
  return result;
}

/** Solo PNG acotado con IHDR válido; evita SVG, MIME falso y cargas desmedidas. */
export function isValidSignaturePng(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 700_000 || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  const data = Buffer.from(value.slice("data:image/png;base64,".length), "base64");
  if (data.length < 80 || data.length > 500_000 || data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" || data.subarray(12, 16).toString("ascii") !== "IHDR") return false;
  const width = data.readUInt32BE(16), height = data.readUInt32BE(20);
  if (width < 80 || width > 4000 || height < 40 || height > 2000 || width * height > 4_000_000 || data[24] !== 8 || ![2, 6].includes(data[25] ?? -1) || data[26] !== 0 || data[27] !== 0 || data[28] !== 0) return false;
  try {
    const chunks: Buffer[] = [];
    let offset = 8, ended = false;
    while (offset + 12 <= data.length) {
      const size = data.readUInt32BE(offset), type = data.subarray(offset + 4, offset + 8).toString("ascii");
      if (offset + 12 + size > data.length) return false;
      let crc = 0xffffffff;
      for (const byte of data.subarray(offset + 4, offset + 8 + size)) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
      if (((crc ^ 0xffffffff) >>> 0) !== data.readUInt32BE(offset + 8 + size)) return false;
      if (type === "IDAT") chunks.push(data.subarray(offset + 8, offset + 8 + size));
      offset += size + 12;
      if (type === "IEND") { ended = size === 0 && offset === data.length; break; }
    }
    if (!ended || !chunks.length) return false;
    const expected = height * (1 + width * (data[25] === 6 ? 4 : 3));
    const pixels = inflateSync(Buffer.concat(chunks), { maxOutputLength: expected });
    if (pixels.length !== expected) return false;
    const channels = data[25] === 6 ? 4 : 3, stride = width * channels;
    let previous = Buffer.alloc(stride), ink = 0;
    const paeth = (a: number, b: number, c: number) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
    for (let y = 0; y < height; y++) {
      const filter = pixels[y * (stride + 1)] ?? 255;
      if (filter > 4) return false;
      const row = Buffer.alloc(stride);
      for (let x = 0; x < stride; x++) {
        const left = x >= channels ? row[x - channels]! : 0, up = previous[x]!, upperLeft = x >= channels ? previous[x - channels]! : 0;
        const predictor = filter === 1 ? left : filter === 2 ? up : filter === 3 ? Math.floor((left + up) / 2) : filter === 4 ? paeth(left, up, upperLeft) : 0;
        row[x] = (pixels[y * (stride + 1) + 1 + x]! + predictor) & 255;
      }
      for (let x = 0; x < stride; x += channels) if ((channels === 3 || row[x + 3]! > 30) && Math.min(row[x]!, row[x + 1]!, row[x + 2]!) < 230) ink++;
      previous = row;
    }
    return ink >= 8;
  } catch { return false; }
}

export function validateSignatures(schema: FormSchemaV2, inputs: SignatureInput[], actorRole: string): string | null {
  const required = requiredSignatureRoles(schema);
  if (!Array.isArray(inputs) || inputs.some((s) => !s || typeof s !== "object") || inputs.length > 4 || new Set(inputs.map((s) => s.role)).size !== inputs.length) return "Las firmas están duplicadas o no son válidas.";
  if (required.some((role) => !inputs.some((s) => s.role === role))) return "Faltan las firmas requeridas del documento.";
  if (actorRole === "reception" && inputs.some((s) => s.role === "professional" || s.role === "supervisor")) return "La firma profesional debe ser registrada por un profesional.";
  if (inputs.some((s) => !["client", "professional", "guardian", "supervisor"].includes(s.role) || typeof s.name !== "string" || !s.name.trim() || s.name.length > 200 || typeof s.document !== "string" || !s.document.trim() || s.document.length > 100 || !isValidSignaturePng(s.signatureDataUrl))) return "Completa nombre, documento y una firma PNG válida para cada firmante.";
  return null;
}

export function formLocalDate(timeZone = "America/Bogota", now = new Date()): string {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now); }
  catch { return formLocalDate("America/Bogota", now); }
}

function reviewDisplay(field: Field, value: FieldValue): string {
  if (field.type === "boolean") return value ? "Sí" : "No";
  if (field.type === "checkgroup") return Array.isArray(value) ? value.join(", ") : "";
  if (field.type === "yesno") {
    const answers = (value ?? {}) as Record<string, unknown>;
    return field.rows.map((question) => `${question}: ${answers[question] === "si" ? "Sí" : answers[question] === "no" ? "No" : "Sin responder"}`).join("; ");
  }
  return String(value ?? "");
}

export type ReusableSection = { id: string; title: string; values: FormValues; items: { label: string; value: string }[] };
/** Solo antecedentes explícitamente marcados; nunca identidad, fechas, sesiones o aceptación. */
export function reusableSections(schema: FormSchemaV2, previousSchema: FormSchemaV2, previous: FormValues, current: FormValues): ReusableSection[] {
  if (requiredSignatureRoles(schema).length || schema.requiresSignature || previousSchema.requiresSignature) return [];
  const previousFields = new Map(previousSchema.sections.flatMap((section) => section.fields.map((field) => [field.key, field] as const)));
  return schema.sections.filter((section) => section.respondent === "client" && section.reusable === true).flatMap((section) => {
    const fields = section.fields.filter((field) => !field.prefill && !["date", "time", "photos", "table"].includes(field.type) && !/consent|autoriz|acept|firma/i.test(`${field.key} ${field.label}`));
    if (!fields.length || fields.some((field) => {
      const value = current[field.key];
      return previousFields.get(field.key)?.type !== field.type || (value !== undefined && value !== null && value !== "" && !(Array.isArray(value) && value.length === 0));
    })) return [];
    const safe = sanitizeValues({ ...schema, sections: [{ ...section, fields }] }, previous);
    const entries = fields.filter((field) => safe[field.key] !== undefined && safe[field.key] !== null && safe[field.key] !== "");
    if (!entries.length) return [];
    return [{ id: section.id, title: section.title, values: Object.fromEntries(entries.map((field) => [field.key, safe[field.key]])), items: entries.map((field) => ({ label: field.label, value: reviewDisplay(field, safe[field.key]) })) }];
  });
}
