import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { createDocumentSnapshot } from "@/lib/form-document";
const f = vi.hoisted(() => ({ record: null as any, template: null as any, client: null as any, role: "staff", returning: [] as any[], updates: [] as any[], conditions: [] as any[], configured: false, finalConflict: false, render: vi.fn(), findRecord: vi.fn(), findTemplate: vi.fn(), findClient: vi.fn(), insert: vi.fn() }));
vi.mock("@vitalsync/db", async () => ({ ...await import("../../../../packages/db/src/schema"), db: {
  query: { clientForms: { findFirst: f.findRecord }, formTemplates: { findFirst: f.findTemplate }, clients: { findFirst: f.findClient }, tenants: { findFirst: async () => ({ name: "Negocio" }) }, tenantBranding: { findFirst: async () => null }, bookings: { findFirst: async () => null } },
  update: () => ({ set: (payload: unknown) => { f.updates.push(payload); return { where: (condition: unknown) => { f.conditions.push(condition); return { returning: async () => f.finalConflict && f.updates.length === 2 ? [] : f.returning }; } }; } }),
  delete: () => ({ where: (condition: unknown) => { f.conditions.push(condition); return { returning: async () => f.returning }; } }),
  insert: f.insert,
} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const navigation = vi.hoisted(() => ({ redirect: vi.fn() }));
vi.mock("next/navigation", () => navigation);
vi.mock("@/lib/require-membership", () => { const m = async () => ({ tenantId: "tenant-A", userId: "user", role: f.role }); return { requireMembership: m, requireActiveMembership: m }; });
vi.mock("@/lib/storage-r2", () => ({ isR2Configured: () => f.configured, tenantKey: (...parts: string[]) => parts.join("/"), uploadToR2: vi.fn(), downloadFromR2: vi.fn() }));
vi.mock("@/lib/forms-pdf", () => ({ buildPdfSections: vi.fn(), orderPhotos: (refs: unknown) => refs, photoKindLabel: vi.fn(), renderFormPdf: f.render }));
import { saveClinicalRecord, deleteClinicalRecord, startClinicalRecord } from "@/app/(tenant)/clients/[id]/forms/actions";
const query = (condition: any) => new PgDialect().sqlToQuery(condition);
const input = () => ({ formId: "record", expectedVersion: "2026-11-07 12:00:00+00", values: { name: "Ana" } });
beforeEach(() => {
  f.render.mockReset(); f.render.mockResolvedValue(Buffer.from("pdf"));
  f.role = "staff"; f.configured = false; f.finalConflict = false; f.updates = []; f.conditions = []; f.returning = [{ version: "new-version" }];
  f.template = { id: "template", name: "Original", description: "Texto original", schema: { version: 2, sections: [{ id: "s", title: "Datos", fields: [{ type: "text", key: "name", label: "Nombre" }] }] } };
  f.client = { id: "client", name: "Ana", documentId: "123" };
  f.record = { id: "record", clientId: "client", templateId: "template", tenantId: "tenant-A", status: "draft", data: {}, files: { documentSnapshot: createDocumentSnapshot(f.template, f.client) }, updatedAt: new Date("2026-11-07T12:00:00Z"), versionToken: input().expectedVersion };
  f.findRecord.mockImplementation(async () => f.record); f.findTemplate.mockImplementation(async () => f.template); f.findClient.mockImplementation(async () => f.client); f.insert.mockClear();
});
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGQAAAAyCAYAAACqNX6+AAAAPElEQVR4nO3RwQkAMAwDMe+/dLtCXsEtEtwElwAAAABvOsNYYkgZQ8oYUsYQAAAAAAAAAAAAAAAAAPjHBXdJMc/qHF2AAAAAAElFTkSuQmCC";
const signatures = [{ role: "client" as const, name: "Ana", document: "123", signatureDataUrl: png }, { role: "professional" as const, name: "Luz", document: "456", signatureDataUrl: png }];
describe("guardado de documentos", () => {
  it("preserva snapshot y respuestas sin exigir almacenamiento; filtra tenant y CAS", async () => {
    f.template.name = "Nombre cambiado"; f.template.schema.sections[0].fields[0].label = "Otro";
    const result = await saveClinicalRecord(input());
    expect(result).toMatchObject({ success: true, warning: expect.stringContaining("Borrador") });
    expect(f.updates[0].files.documentSnapshot.name).toBe("Original"); expect(f.updates[0].data).toEqual({ name: "Ana" });
    const { sql, params } = query(f.conditions[0]); expect(sql).toContain('"client_forms"."updated_at"::text'); expect(params).toContain("draft"); expect(params).toContain("tenant-A"); expect(params).toContain(input().expectedVersion);
    const lookup = query(f.findRecord.mock.calls.at(-1)![0].where); expect(lookup.params).toContain("tenant-A");
  });
  it("firma con ambas identidades y finaliza con segundo CAS draft", async () => {
    f.configured = true; f.record.files.documentSnapshot.schema.requiresSignature = true; f.record.files.documentSnapshot.schema.signatureRoles = ["client", "professional"];
    expect(await saveClinicalRecord({ ...input(), sign: { signatures } })).toMatchObject({ success: true });
    expect(f.render).toHaveBeenCalledWith(expect.objectContaining({ documentTitle: "Original", signatures: expect.arrayContaining([expect.objectContaining({ name: "Ana", role: "client" }), expect.objectContaining({ name: "Luz", role: "professional" })]) }));
    expect(f.updates[1].status).toBe("signed"); expect(f.updates[1].files.signatures).toHaveLength(2);
    expect(query(f.conditions[1]).params).toContain("draft"); expect(query(f.conditions[1]).params).toContain("new-version");
  });
  it("rechaza carrera después de guardar borrador y antes de cerrar firmado", async () => {
    f.configured = true; f.finalConflict = true; f.record.files.documentSnapshot.schema.requiresSignature = true; f.record.files.documentSnapshot.schema.signatureRoles = ["client", "professional"];
    expect(await saveClinicalRecord({ ...input(), sign: { signatures } })).toMatchObject({ error: expect.stringContaining("durante la generación") });
    const finalWhere = query(f.conditions[1]); expect(finalWhere.params).toContain("draft"); expect(finalWhere.params).toContain("new-version");
  });
  it("genera PDF real de muestra con dos firmas PNG y texto original", async () => {
    const pdf = await vi.importActual<typeof import("@/lib/forms-pdf")>("@/lib/forms-pdf");
    const buffer = await pdf.renderFormPdf({ tenantName: "Clínica Demo", documentTitle: "Consentimiento demostrativo", documentSubtitle: "Documento de prueba. Aceptación informada para verificación local.", clientName: "Ana Ejemplo", sections: [{ title: "Atención", description: "Se explican procedimiento, beneficios y riesgos antes de firmar.", blocks: [{ kind: "fields", items: [{ label: "Procedimiento", value: "Valoración facial" }] }] }], signatures: signatures.map((signature) => ({ role: signature.role, name: signature.name, document: signature.document, dataUrl: signature.signatureDataUrl, signedAt: new Date("2026-11-07T12:00:00Z") })), generatedAt: new Date("2026-11-07T12:00:00Z") });
    expect(buffer.subarray(0, 4).toString()).toBe("%PDF"); expect(buffer.length).toBeGreaterThan(2000);
    const { mkdir, writeFile } = await import("node:fs/promises"); await mkdir("/tmp/vitalsync-forms-review", { recursive: true }); await writeFile("/tmp/vitalsync-forms-review/firmado-demo.pdf", buffer);
    const { getBuiltinTemplate } = await import("@/lib/clinical-templates");
    const { validateRequired } = await import("@/lib/form-schema");
    const template = getBuiltinTemplate("consentimiento-limpieza-facial")!;
    const values = { nombre: "Ana Ejemplo", documento: "DEMO-123456", telefono: "3000000000", fecha_nacimiento: "1990-01-15", fecha: "2026-11-07", profesional: "Dra. Luz Ejemplo", pasos_cosmeticos: ["Limpieza y preparación", "Exfoliación cosmética", "Mascarilla e hidratación", "Protector solar"], otro_paso: "No corresponde", autoriza_aparatologia: "Autoriza", equipos: ["Paleta ultrasónica"], comprende_riesgos: true, declara_antecedentes: true, observaciones: "Datos ficticios de validación: alergia declarada a fragancias. Se adapta el protocolo y se confirma el estado de la piel antes de iniciar.", autoriza_procedimiento: true, autoriza_fotos: "Autoriza", autoriza_publicidad: "No autoriza", cuidados: "Evitar exposición solar directa, utilizar protector solar según indicaciones, no manipular la piel y consultar si aparece una reacción persistente. Se entregaron y explicaron recomendaciones de cuidado." };
    expect(validateRequired(template.schema, values)).toEqual([]);
    const full = await pdf.renderFormPdf({ tenantName: "VitalSync — Centro demostrativo", documentTitle: template.name, documentSubtitle: template.description, clientName: values.nombre, sections: pdf.buildPdfSections(template.schema, values), signatures: signatures.map((signature) => ({ role: signature.role, name: signature.role === "client" ? values.nombre : values.profesional, document: signature.role === "client" ? values.documento : "DEMO-PRO-456", dataUrl: signature.signatureDataUrl, signedAt: new Date("2026-11-07T12:00:00Z") })), generatedAt: new Date("2026-11-07T12:00:00Z") });
    expect(full.subarray(0, 4).toString()).toBe("%PDF");
    await writeFile("/tmp/vitalsync-forms-review/consentimiento-completo-demo.pdf", full);
    await writeFile("/tmp/vitalsync-forms-review/consentimiento-completo-esperado.json", JSON.stringify({ sections: template.schema.sections.map((section) => ({ title: section.title, description: section.description })), values }));
  });
  it("si falla PDF conserva respuestas como draft y jamás marca firmado", async () => {
    f.configured = true; f.record.files.documentSnapshot.schema.requiresSignature = true; f.record.files.documentSnapshot.schema.signatureRoles = ["client", "professional"];
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {}); f.render.mockRejectedValue(new Error("R2 unavailable"));
    const result = await saveClinicalRecord({ ...input(), sign: { signatures } });
    expect(result).toMatchObject({ success: true, warning: expect.stringContaining("borrador") }); expect(f.updates).toHaveLength(1); expect(f.updates[0].data.name).toBe("Ana"); expect(f.updates[0].status).not.toBe("signed"); consoleError.mockRestore();
  });
  it("rechaza firmado aunque plantilla ya no exija firma y no muta", async () => {
    f.record.status = "signed";
    expect(await saveClinicalRecord(input())).toHaveProperty("error"); expect(f.updates).toHaveLength(0);
  });
  it("rechaza editor desactualizado y carrera con firma entre lectura y UPDATE", async () => {
    expect(await saveClinicalRecord({ ...input(), expectedVersion: "old-version" })).toHaveProperty("error"); expect(f.updates).toHaveLength(0);
    f.returning = []; expect(await saveClinicalRecord(input())).toEqual({ error: expect.stringContaining("cambió o fue firmado") });
  });
  it("no permite guardar si el cliente es ajeno/inexistente", async () => {
    f.client = null; expect(await saveClinicalRecord(input())).toHaveProperty("error"); expect(f.updates).toHaveLength(0);
    expect(query(f.findClient.mock.calls.at(-1)![0].where).params).toContain("tenant-A");
  });
  it("no elimina firmado y exige draft en DELETE para carrera", async () => {
    f.role = "owner"; f.record.status = "signed"; expect(await deleteClinicalRecord("record")).toHaveProperty("error"); expect(f.conditions).toHaveLength(0);
    f.record.status = "draft"; f.returning = []; expect(await deleteClinicalRecord("record")).toHaveProperty("error"); expect(query(f.conditions[0]).params).toContain("draft");
  });
  it("crea el registro y devuelve su ID sin redirección interna de Next", async () => {
    const values = vi.fn(() => ({ returning: async () => [{ id: "consent-123" }] }));
    f.insert.mockReturnValueOnce({ values });
    await expect(startClinicalRecord("client", "template")).resolves.toEqual({
      success: true,
      formId: "consent-123",
    });
    expect(values).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: "tenant-A", clientId: "client", templateId: "template", status: "draft",
    }));
    expect(navigation.redirect).not.toHaveBeenCalled();
  });

  it("muestra error y no crea registros si el rol no permite editar", async () => {
    f.role = "viewer";
    await expect(startClinicalRecord("client", "template")).resolves.toEqual({
      error: expect.stringContaining("No tienes permiso"),
    });
    expect(f.insert).not.toHaveBeenCalled();
  });

  it("crear exige plantilla activa, tenant y cita del mismo cliente", async () => {
    await startClinicalRecord("client", "template", "booking-cross-tenant");
    const lookup = query(f.findTemplate.mock.calls.at(-1)![0].where); expect(lookup.params).toContain(true); expect(lookup.params).toContain("tenant-A"); expect(f.insert).not.toHaveBeenCalled();
  });
});
