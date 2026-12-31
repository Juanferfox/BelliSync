import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { allFields, initialValues, sanitizeValues } from "@/lib/form-schema";
import { BUILTIN_TEMPLATES, getBuiltinTemplate } from "@/lib/clinical-templates";
import { hasFeature } from "@/lib/entitlements";
import { parseFormTemplate } from "@/lib/form-template-validation";

const state = vi.hoisted(() => ({
  role: "owner", feature: true,
  rows: [] as Record<string, unknown>[],
  updates: [] as { data: Record<string, unknown>; where: unknown }[],
  inserts: [] as Record<string, unknown>[],
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/require-membership", () => { const m = async () => ({ tenantId: "tenant-a", role: state.role }); return { requireMembership: m, requireActiveMembership: m }; });
vi.mock("@/lib/require-feature", () => ({ actionHasFeature: async () => state.feature }));
vi.mock("@vitalsync/db", async () => {
  const { formTemplates } = await import("../../../../packages/db/src/schema/forms");
  function matches(row: Record<string, unknown>, where: SQL) {
    const { sql, params } = new PgDialect().sqlToQuery(where);
    const names: Record<string, string> = { id: "id", tenant_id: "tenantId", builtin_key: "builtinKey" };
    return [...sql.matchAll(/"form_templates"\."(id|tenant_id|builtin_key)" = \$(\d+)/g)]
      .every((m) => row[names[m[1]!]!] === params[Number(m[2]) - 1]);
  }
  return {
    formTemplates,
    db: {
      query: { formTemplates: { findFirst: vi.fn(async ({ where }: { where: SQL }) => state.rows.find((row) => matches(row, where))) } },
      update: vi.fn(() => ({ set: (data: Record<string, unknown>) => ({ where: async (where: SQL) => {
        state.updates.push({ data, where });
        for (const row of state.rows) if (matches(row, where)) Object.assign(row, data);
      } }) })),
      insert: vi.fn(() => ({ values: (data: Record<string, unknown>) => {
        state.inserts.push(data);
        return { returning: async () => [{ id: "new-template" }] };
      } })),
    },
  };
});
import { copyBuiltinTemplate, duplicateTemplate, installBuiltinTemplate, saveTemplate, toggleTemplate } from "@/app/(tenant)/settings/forms/actions";
const input = () => ({
  name: "Valoración", description: "Ficha propia", appliesTo: "client",
  schema: { version: 2, sections: [{ id: "main", title: "Antecedentes", respondent: "client", fields: [
    { key: "nombre", label: "Nombre", type: "text", prefill: "client.name" },
  ] }] },
});
beforeEach(() => { state.role = "owner"; state.feature = true; state.rows = []; state.updates = []; state.inserts = []; });

describe("frontera de plantillas", () => {
  it.each(["staff", "reception", "client"])("rechaza mutaciones directas para rol %s", async (role) => {
    state.role = role;
    expect(await saveTemplate(input())).toHaveProperty("success", false);
    await installBuiltinTemplate("historia-clinica-facial");
    await copyBuiltinTemplate("historia-clinica-facial");
    await duplicateTemplate("foreign"); await toggleTemplate("foreign");
    expect(state.inserts).toHaveLength(0); expect(state.updates).toHaveLength(0);
  });
  it("aplica gate de plan también a llamadas directas", async () => {
    state.feature = false;
    expect(await saveTemplate(input())).toHaveProperty("success", false);
    await installBuiltinTemplate("historia-clinica-facial"); await copyBuiltinTemplate("historia-clinica-facial"); await duplicateTemplate("own"); await toggleTemplate("own");
    expect(state.inserts).toHaveLength(0); expect(state.updates).toHaveLength(0);
  });
  it("no permite editar, duplicar o activar una plantilla de otro tenant", async () => {
    state.rows.push({ id: "foreign", tenantId: "tenant-b", ...input(), active: false });
    expect(await saveTemplate(input(), "foreign")).toHaveProperty("success", false);
    await duplicateTemplate("foreign"); await toggleTemplate("foreign");
    expect(state.inserts).toHaveLength(0); expect(state.updates).toHaveLength(0);
    expect(state.rows[0]).toHaveProperty("active", false);
  });
  it("valida el schema y la precarga antes de persistir", async () => {
    const invalid = input(); invalid.schema.sections[0]!.fields[0]!.type = "boolean";
    expect(await saveTemplate(invalid)).toHaveProperty("success", false);
    expect(await saveTemplate({ ...input(), name: " " })).toHaveProperty("success", false);
    expect(state.inserts).toHaveLength(0);
  });
  it("crea v2 y mantiene claves al editar, incrementando revisión y separando adaptación", async () => {
    expect(await saveTemplate(input())).toEqual({ success: true, id: "new-template" });
    expect(state.inserts[0]).toMatchObject({ tenantId: "tenant-a", schemaVersion: 2, schema: { revision: 1 } });
    state.rows.push({ id: "own", tenantId: "tenant-a", ...input(), builtinKey: "historia-clinica-facial" });
    const changed = input(); changed.name = "Mi ficha";
    expect(await saveTemplate(changed, "own")).toEqual({ success: true, id: "own" });
    expect(state.rows[0]).toMatchObject({ name: "Mi ficha", builtinKey: null, schema: { revision: 2 } });
    const where = new PgDialect().sqlToQuery(state.updates[0]!.where as SQL);
    expect(where.params).toEqual(["own", "tenant-a"]);
  });
  it("crea otra copia del catálogo actual sin cambiar la instalación adaptada", async () => {
    const original = { id: "adapted", tenantId: "tenant-a", builtinKey: "historia-clinica-facial", name: "Mi ficha", schema: { version: 2, revision: 1, sections: [] } };
    state.rows.push(structuredClone(original));
    await copyBuiltinTemplate("historia-clinica-facial");
    expect(state.rows[0]).toEqual(original);
    expect(state.updates).toHaveLength(0);
    expect(state.inserts[0]).toMatchObject({ tenantId: "tenant-a", schemaVersion: 2, schema: getBuiltinTemplate("historia-clinica-facial")!.schema });
    expect(state.inserts[0]).not.toHaveProperty("builtinKey");
  });
  it("instalar no sobreescribe personalizaciones existentes y no usa copias de otro tenant", async () => {
    state.rows.push({ id: "custom", tenantId: "tenant-a", builtinKey: "historia-clinica-facial", name: "Personalizada", schema: { custom: true } });
    await installBuiltinTemplate("historia-clinica-facial");
    expect(state.updates).toHaveLength(0); expect(state.inserts).toHaveLength(0);
    state.rows[0]!.tenantId = "tenant-b";
    await installBuiltinTemplate("historia-clinica-facial");
    expect(state.inserts[0]).toMatchObject({ tenantId: "tenant-a", builtinKey: "historia-clinica-facial", schemaVersion: 2 });
  });
});

describe("catálogo y disponibilidad", () => {
  it("valida todo el catálogo antes de ofrecer instalación", () => {
    for (const { key: _, ...template } of BUILTIN_TEMPLATES) expect(parseFormTemplate(template)).toHaveProperty("success", true);
  });
  it("ofrece formularios en Starter y legacy sin liberar otras funciones", () => {
    for (const plan of ["starter", "plus", "extra", "pro", "business", "enterprise", null]) expect(hasFeature(plan, "forms")).toBe(true);
    expect(hasFeature("starter", "accounting")).toBe(false);
    expect(hasFeature("plus", "custom_domain")).toBe(false);
  });
  it("separa autorizaciones de fotos sin precarga ni consentimiento implícito", () => {
    for (const template of BUILTIN_TEMPLATES) {
      const permissions = allFields(template.schema).filter((f) => ["autoriza_fotos", "autoriza_publicidad"].includes(f.key));
      expect(permissions).toHaveLength(2);
      for (const field of permissions) {
        expect(field).toMatchObject({ type: "select", options: ["Autoriza", "No autoriza"] });
        expect(field.prefill).toBeUndefined(); expect(initialValues(template.schema)[field.key]).toBe("");
      }
    }
  });
  it("excluye equipos sin autorización y exige solo firmas cliente y profesional", () => {
    const template = getBuiltinTemplate("consentimiento-limpieza-facial")!;
    expect(template.schema.signatureRoles).toEqual(["client", "professional"]);
    const safe = sanitizeValues(template.schema, { autoriza_aparatologia: "No autoriza", equipos: ["Alta frecuencia"] });
    expect(safe).not.toHaveProperty("equipos");
    expect(sanitizeValues(template.schema, { autoriza_aparatologia: "Autoriza", equipos: ["Alta frecuencia"] })).toHaveProperty("equipos", ["Alta frecuencia"]);
    expect(template.schema.sections.map((s) => s.description).join(" ")).toContain("Puede hacer preguntas y retirar su consentimiento en cualquier momento.");
  });
  it("permite revisar antecedentes de la ficha facial sin reutilizar autorizaciones", () => {
    const schema = getBuiltinTemplate("historia-clinica-facial")!.schema;
    expect(schema.sections.find((s) => s.id === "antecedentes")).toMatchObject({ respondent: "client", reusable: true });
    expect(schema.sections.find((s) => s.id === "fotos")?.reusable).not.toBe(true);
  });
  it("cubre la ficha facial de referencia y conserva las claves del historial anterior", () => {
    const schema = getBuiltinTemplate("historia-clinica-facial")!.schema;
    const fields = allFields(schema);
    const byKey = new Map(fields.map((field) => [field.key, field]));
    // Correspondencia con los bloques del formato en papel, no con el orden del editor.
    const blocks = {
      identidad: ["nombre", "documento", "fecha_nacimiento", "edad", "telefono", "email", "direccion", "ocupacion", "como_se_entero", "fecha_valoracion"],
      antecedentes: ["alergias", "alergias_detalle", "enfermedades_piel", "enfermedades_piel_detalle", "enfermedades_sistemicas", "enfermedades_sistemicas_detalle", "medicacion_actual", "medicamentos", "embarazo", "lactancia", "lesiones_activas", "antecedentes_otros"],
      profesional: ["tipo_piel", "fototipo", "alteraciones", "firmeza", "observacion_zonas", "piel_observaciones", "productos_utilizar", "aparatologia_utilizar", "objetivo_tratamiento", "protocolo_plan", "cuidados_plan", "observaciones_adicionales"],
      seguimiento: ["motivo_consulta", "antecedentes", "productos_actuales", "control_sesiones", "tratamientos_recientes", "autoriza_fotos", "fotografias", "autoriza_publicidad", "recomendaciones", "recomendaciones_otras"],
    };
    for (const keys of Object.values(blocks)) for (const key of keys) expect(byKey.has(key), key).toBe(true);
    expect(byKey.get("direccion")).toMatchObject({ prefill: "client.address" });
    expect(byKey.get("observacion_zonas")).toMatchObject({ type: "table", columns: [{ key: "zona", label: "Zona" }, { key: "hallazgo", label: "Hallazgo" }] });
    expect(byKey.get("alteraciones")).toMatchObject({ options: expect.arrayContaining(["Deshidratación", "Descamación", "Poros dilatados", "Sebo aumentado", "Comedones abiertos (puntos negros)", "Comedones cerrados (puntos blancos)", "Acné activo", "Manchas solares", "Arrugas finas"]) });
    const fototipo = byKey.get("fototipo");
    expect(fototipo?.type).toBe("select");
    if (fototipo?.type === "select") {
      expect(fototipo.options).toHaveLength(6);
      expect(fototipo.options.every((option) => option.includes(" — "))).toBe(true);
    }
    expect(byKey.get("productos_utilizar")).toMatchObject({ options: ["Desmaquillante", "Limpiador", "Exfoliante", "Gel", "Tónico", "Sérum", "Mascarilla", "Crema", "Protector solar"] });
    expect(byKey.get("aparatologia_utilizar")).toMatchObject({ options: ["Vapor", "Paleta ultrasónica", "Alta frecuencia", "Extractor", "Otro"] });
    for (const field of fields) if ("options" in field) expect(new Set(field.options).size).toBe(field.options.length);
  });
  it("revisa tratamientos previos con fechas y detalles solo ante Sí y sin respuestas predeterminadas", () => {
    const schema = getBuiltinTemplate("historia-clinica-facial")!.schema;
    const section = schema.sections.find((s) => s.id === "tratamientos")!;
    expect(section).toMatchObject({ respondent: "client", reusable: true });
    for (const name of ["limpieza_facial", "peeling", "microdermoabrasion", "laser", "acidos_retinoides", "otro_tratamiento"]) {
      const key = `reciente_${name}`;
      expect(section.fields.find((f) => f.key === key)).toMatchObject({ type: "select", options: ["Sí", "No"] });
      expect(initialValues(schema)[key]).toBe("");
      expect(sanitizeValues(schema, { [key]: "No", [`${key}_detalle`]: "oculto", [`${key}_fecha`]: "2026-10-01" })).not.toHaveProperty(`${key}_detalle`);
      expect(sanitizeValues(schema, { [key]: "Sí", [`${key}_fecha`]: "2026-10-01", [`${key}_detalle`]: "Confirmado" })).toMatchObject({ [`${key}_detalle`]: "Confirmado", [`${key}_fecha`]: "2026-10-01" });
    }
    const newKeys = ["direccion", "ocupacion", "como_se_entero", "enfermedades_piel", "enfermedades_sistemicas", "medicacion_actual", "embarazo", "lactancia", ...section.fields.map((f) => f.key)];
    for (const field of allFields(schema)) if (newKeys.includes(field.key)) expect(field.required, field.key).not.toBe(true);
  });
  it("precarga teléfono y nacimiento también en el consentimiento por atención", () => {
    const fields = allFields(getBuiltinTemplate("consentimiento-limpieza-facial")!.schema);
    expect(fields.find((f) => f.key === "telefono")).toMatchObject({ type: "phone", prefill: "client.phone" });
    expect(fields.find((f) => f.key === "fecha_nacimiento")).toMatchObject({ type: "date", prefill: "client.dob" });
  });

});
