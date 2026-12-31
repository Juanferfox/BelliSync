import { describe, it, expect } from "vitest";
import { deflateSync } from "node:zlib";
import { createDocumentSnapshot, readDocumentSnapshot, valuesForRole, validateSignatures, isValidSignaturePng, formLocalDate, reusableSections } from "@/lib/form-document";
import { copyConfirmedValues } from "@/lib/form-review";
import type { FormSchemaV2 } from "@/lib/form-schema";
const schema: FormSchemaV2 = { version: 2, requiresSignature: true, signatureRoles: ["client", "professional"], sections: [{ id: "client", title: "Cliente", respondent: "client", fields: [{ key: "name", type: "text", label: "Nombre" }] }, { id: "professional", title: "Valoración", respondent: "professional", fields: [{ key: "diagnosis", type: "text", label: "Diagnóstico" }] }] };
function signaturePng(transparent = false) {
  const chunk = (type: string, data: Buffer) => { const n = Buffer.alloc(4); n.writeUInt32BE(data.length); let crc = 0xffffffff; for (const byte of Buffer.concat([Buffer.from(type), data])) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); } const checksum = Buffer.alloc(4); checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0); return Buffer.concat([n, Buffer.from(type), data, checksum]); };
  const header = Buffer.alloc(13); header.writeUInt32BE(100); header.writeUInt32BE(50, 4); header[8] = 8; header[9] = 6;
  const pixels = Buffer.alloc(50 * 401); for (let y = 10; y < 15; y++) for (let x = 10; x < 20; x++) pixels[y * 401 + 1 + x * 4 + 3] = transparent ? 0 : 255;
  return `data:image/png;base64,${Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header), chunk("IDAT", deflateSync(pixels)), chunk("IEND", Buffer.alloc(0))]).toString("base64")}`;
}
describe("copia documental y firmas", () => {
  it("congela texto, schema, identidad y revisión independiente de la plantilla", () => {
    const template = { name: "Consentimiento", description: "Acepto texto original", schema: structuredClone(schema) };
    const snapshot = createDocumentSnapshot(template, { name: "Ana", documentId: "123" });
    template.description = "Otro texto"; template.schema.sections[0]!.fields[0]!.label = "Otro";
    expect(snapshot.description).toBe("Acepto texto original"); expect(snapshot.schema.sections[0]!.fields[0]!.label).toBe("Nombre");
    expect(readDocumentSnapshot({ documentSnapshot: snapshot })?.clientName).toBe("Ana");
    expect(() => readDocumentSnapshot({ documentSnapshot: {} })).toThrow();
    expect(() => readDocumentSnapshot({ documentSnapshot: { ...snapshot, schema: { version: 2, sections: [{}] } } })).toThrow();
  });
  it("recepción no altera respuestas profesionales y fotos de otro tenant no entran", () => {
    const withPhoto: FormSchemaV2 = { ...schema, sections: [...schema.sections, { id: "photo", title: "Fotos", fields: [{ key: "photos", label: "Fotos", type: "photos" }] }] };
    const values = valuesForRole(withPhoto, { name: "Ana", diagnosis: "fraude", photos: [{ key: "tenants/otro/foto.png" }] }, { diagnosis: "Original" }, "reception", "actual");
    expect(values.diagnosis).toBe("Original"); expect(values.photos).toEqual([]);
  });
  it("rechaza borrar indirectamente información profesional con condición del cliente", () => {
    const conditional: FormSchemaV2 = { version: 2, sections: [{ id: "client", title: "Cliente", fields: [{ key: "condition", type: "boolean", label: "Condición" }] }, { id: "pro", title: "Profesional", respondent: "professional", fields: [{ key: "diagnosis", type: "text", label: "Diagnóstico", showWhen: { field: "condition", equals: true } }] }] };
    expect(() => valuesForRole(conditional, { condition: false }, { condition: true, diagnosis: "dato profesional" }, "reception", "tenant")).toThrow(/profesional/);
  });
  it("reutiliza únicamente antecedentes marcados vacíos y compatibles", () => {
    const reusable: FormSchemaV2 = { version: 2, sections: [{ id: "health", title: "Antecedentes", respondent: "client", reusable: true, fields: [{ key: "allergies", label: "Alergias", type: "textarea" }, { key: "name", label: "Nombre", type: "text", prefill: "client.name" }, { key: "date", label: "Fecha", type: "date" }] }] };
    expect(reusableSections(reusable, reusable, { allergies: "Penicilina", name: "Ana", date: "2026-01-01" }, {})).toMatchObject([{ values: { allergies: "Penicilina" } }]);
    expect(reusableSections(reusable, reusable, { allergies: "Penicilina" }, { allergies: "Actual" })).toEqual([]);
    expect(reusableSections({ ...reusable, requiresSignature: true }, reusable, { allergies: "Penicilina" }, {})).toEqual([]);
  });
  it("presenta antecedentes legibles sin alterar respuestas para la copia", () => {
    const readable: FormSchemaV2 = { version: 2, sections: [{ id: "health", title: "Antecedentes", respondent: "client", reusable: true, fields: [{ key: "pregnant", type: "boolean", label: "Embarazo" }, { key: "conditions", type: "checkgroup", label: "Condiciones", options: ["Diabetes", "Asma"] }, { key: "habits", type: "yesno", label: "Hábitos", rows: ["¿Fuma?", "¿Consume alcohol?"] }] }] };
    const previous = { pregnant: false, conditions: ["Diabetes", "Asma"], habits: { "¿Fuma?": "no", "¿Consume alcohol?": "si" } };
    const sections = reusableSections(readable, readable, previous, {});
    expect(sections[0]?.items).toEqual([{ label: "Embarazo", value: "No" }, { label: "Condiciones", value: "Diabetes, Asma" }, { label: "Hábitos", value: "¿Fuma?: No; ¿Consume alcohol?: Sí" }]);
    expect(sections[0]?.values).toEqual(previous);
    expect(sections[0]?.items.some((item) => /[{}\[\]]|true|false/.test(item.value))).toBe(false);
  });
  it("requiere ambas firmas, nombre y documento y rechaza recepción como profesional", () => {
    const client = { role: "client" as const, name: "Ana", document: "123", signatureDataUrl: signaturePng() };
    const professional = { ...client, role: "professional" as const, name: "Dra. Luz", document: "456" };
    expect(validateSignatures(schema, [client], "staff")).toMatch(/Faltan/);
    expect(validateSignatures(schema, [client, professional], "reception")).toMatch(/profesional/);
    expect(validateSignatures(schema, [client, professional], "staff")).toBeNull();
    expect(validateSignatures(schema, [client, { ...professional, document: "" }], "staff")).toMatch(/Completa/);
  });
  it("rechaza SVG, MIME falso, PNG truncado y payload desmedido", () => {
    expect(isValidSignaturePng(signaturePng())).toBe(true);
    for (const input of ["data:image/svg+xml;base64,AAAA", "data:image/png;base64," + Buffer.alloc(100).toString("base64"), signaturePng().slice(0, -30), "data:image/png;base64," + "A".repeat(700001)]) expect(isValidSignaturePng(input)).toBe(false);
  });
  it("no acepta lienzo transparente ni reutiliza defaults como respuestas al copiar", () => {
    expect(isValidSignaturePng(signaturePng(true))).toBe(false);
    const current = { pregnant: false, habits: { Fuma: "" }, allergies: "Actual" };
    const prior = { pregnant: true, habits: { Fuma: "no" }, allergies: "Anterior" };
    expect(copyConfirmedValues(current, {}, new Set(["allergies"]), prior)).toEqual({ pregnant: true, habits: { Fuma: "no" }, allergies: "Actual" });
    expect(copyConfirmedValues(current, { pregnant: false }, new Set(), prior).pregnant).toBe(false);
  });
  it("usa la fecha local del negocio alrededor de medianoche UTC", () => {
    expect(formLocalDate("America/Bogota", new Date("2026-11-08T01:00:00Z"))).toBe("2026-11-07");
  });
});
