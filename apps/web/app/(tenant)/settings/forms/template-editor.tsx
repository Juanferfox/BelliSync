"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, InputText, InputTextarea } from "@/lib/primereact";
import { FormRendererV2 } from "@/components/forms/form-renderer-v2";
import { allFields, initialValues, type Field, type FormSchemaV2, type FormValues, type PrefillSource, type Section } from "@/lib/form-schema";
import { prefillValues } from "@/lib/form-prefill";
import { saveTemplate } from "./actions";

type Template = { id: string; name: string; description: string; appliesTo: string; schema: FormSchemaV2 };
const TYPES: { value: Field["type"]; label: string }[] = [
  { value: "text", label: "Texto corto" }, { value: "textarea", label: "Texto largo" },
  { value: "number", label: "Número" }, { value: "date", label: "Fecha" }, { value: "time", label: "Hora" },
  { value: "email", label: "Correo" }, { value: "phone", label: "Teléfono" },
  { value: "select", label: "Una opción" }, { value: "checkgroup", label: "Varias opciones" },
  { value: "boolean", label: "Casilla de confirmación" }, { value: "yesno", label: "Rejilla Sí/No" },
  { value: "table", label: "Tabla" }, { value: "photos", label: "Fotografías" },
];
const SOURCES: { value: PrefillSource; label: string; types: Field["type"][] }[] = [
  { value: "client.name", label: "Nombre del cliente", types: ["text", "textarea"] },
  { value: "client.document", label: "Documento", types: ["text"] },
  { value: "client.dob", label: "Fecha de nacimiento", types: ["date"] },
  { value: "client.age", label: "Edad", types: ["number"] },
  { value: "client.phone", label: "Teléfono", types: ["phone", "text"] },
  { value: "client.email", label: "Correo del cliente", types: ["email", "text"] },
  { value: "client.address", label: "Dirección", types: ["text", "textarea"] },
  { value: "today", label: "Fecha actual", types: ["date"] },
];
const control = "p-inputtext p-component w-full";
const blankSchema: FormSchemaV2 = {
  version: 2, requiresSignature: false,
  sections: [{ id: "seccion_1", title: "Datos generales", respondent: "client", fields: [
    { key: "nombre", label: "Nombre completo", type: "text", prefill: "client.name", required: true },
  ] }],
};
function move<T>(list: T[], index: number, direction: number): T[] {
  const next = [...list];
  const target = index + direction;
  if (target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

export function TemplateEditor({ template }: { template?: Template }) {
  const router = useRouter();
  const [name, setName] = useState(template?.name ?? "");
  const [description, setDescription] = useState(template?.description ?? "");
  const [appliesTo, setAppliesTo] = useState(template?.appliesTo ?? "client");
  const [schema, setSchema] = useState<FormSchemaV2>(template?.schema ?? blankSchema);
  const [preview, setPreview] = useState(false);
  const [previewValues, setPreviewValues] = useState<FormValues>({});
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function update(next: FormSchemaV2) {
    // Al quitar/reordenar preguntas se eliminan dependencias que dejaron de ser anteriores.
    const previous = new Map<string, Field>();
    next = { ...next, sections: next.sections.map((section) => ({ ...section, fields: section.fields.map((field) => {
      const source = field.showWhen ? previous.get(field.showWhen.field) : undefined;
      const conditionValid = !field.showWhen || (source && !source.showWhen && !("computed" in source && source.computed)
        && ["text", "textarea", "number", "date", "time", "email", "phone", "select", "boolean"].includes(source.type)
        && typeof field.showWhen.equals === (source.type === "number" ? "number" : source.type === "boolean" ? "boolean" : "string")
        && (source.type !== "select" || source.options.includes(field.showWhen.equals as string)));
      const result = conditionValid ? field : { ...field, showWhen: undefined };
      previous.set(field.key, result);
      return result;
    }) })) };
    setSchema(next);
  }
  function sectionAt(index: number, patch: Partial<Section>) {
    update({ ...schema, sections: schema.sections.map((s, i) => i === index ? { ...s, ...patch } : s) });
  }
  function fieldAt(si: number, fi: number, next: Field) {
    sectionAt(si, { fields: schema.sections[si]!.fields.map((f, i) => i === fi ? next : f) });
  }
  function changeType(field: Field, type: Field["type"]): Field {
    const base = { key: field.key, label: field.label, required: field.required, width: field.width, help: field.help, showWhen: field.showWhen };
    switch (type) {
      case "select": case "checkgroup": return { ...base, type, options: ["Opción 1", "Opción 2"] };
      case "yesno": return { ...base, type, rows: ["Pregunta"] };
      case "table": return { ...base, type, columns: [{ key: "columna_1", label: "Descripción" }], minRows: 1 };
      case "photos": return { ...base, type, max: 12 };
      default: return { ...base, type };
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    startTransition(async () => {
      try {
        const result = await saveTemplate({ name, description, appliesTo, schema }, template?.id);
        if (!result.success) { setError(result.error); return; }
        router.push(`/settings/forms?template=${result.id}&saved=1`);
        router.refresh();
      } catch { setError("No se pudo guardar. Intenta nuevamente."); }
    });
  }
  const fields = allFields(schema);

  return <form onSubmit={submit} className="flex flex-column gap-4">
    <div className="grid! grid-cols-1! gap-3 md:grid-cols-2!">
      <label>Nombre de la plantilla<InputText className="w-full" value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} /></label>
      <label>Se utiliza en<select className={control} value={appliesTo} onChange={(e) => setAppliesTo(e.target.value)}>
        <option value="client">Ficha del cliente</option><option value="booking">Cada atención / reserva</option><option value="intake">Ingreso</option>
      </select></label>
    </div>
    <label>Descripción<InputTextarea className="w-full" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} /></label>
    <label className="flex align-items-center gap-2"><input type="checkbox" checked={!!schema.requiresSignature} onChange={(e) => update({ ...schema, requiresSignature: e.target.checked, sections: schema.sections.map((s) => ({ ...s, reusable: e.target.checked ? undefined : s.reusable })), signatureRoles: e.target.checked ? ["client", "professional"] : undefined })} />Requiere firma y cierre del registro</label>
    {schema.requiresSignature && <fieldset className="border-1 border-round p-3"><legend>Firmas requeridas</legend>
      <p className="text-sm">Selecciona solo quienes deban firmar cada registro. Acudiente y supervisor son opcionales.</p>
      {([ ["client", "Cliente"], ["professional", "Profesional"], ["guardian", "Acudiente"], ["supervisor", "Supervisor"] ] as const).map(([role, label]) => <label key={role} className="inline-flex align-items-center gap-2 mr-4">
        <input type="checkbox" checked={(schema.signatureRoles ?? ["client"]).includes(role)} onChange={(e) => update({ ...schema, signatureRoles: e.target.checked ? [...(schema.signatureRoles ?? ["client"]), role] : (schema.signatureRoles ?? ["client"]).filter((r) => r !== role) })} />{label}
      </label>)}
    </fieldset>}
    {schema.sections.map((section, si) => <fieldset key={section.id} className="border-1 border-round border-border p-3 flex flex-column gap-3">
      <legend>Sección {si + 1}</legend>
      <div className="flex flex-wrap gap-2"><Button type="button" outlined size="small" disabled={si === 0} onClick={() => update({ ...schema, sections: move(schema.sections, si, -1) })} label="Subir sección" /><Button type="button" outlined size="small" disabled={si === schema.sections.length - 1} onClick={() => update({ ...schema, sections: move(schema.sections, si, 1) })} label="Bajar sección" /><Button type="button" outlined severity="danger" size="small" onClick={() => update({ ...schema, sections: schema.sections.filter((_, i) => i !== si) })} label="Quitar sección" /></div>
      <label>Título<InputText className="w-full" value={section.title} onChange={(e) => sectionAt(si, { title: e.target.value })} required /></label>
      <label>Texto explicativo (se incluye completo en el registro y PDF)<InputTextarea className="w-full" rows={3} value={section.description ?? ""} onChange={(e) => sectionAt(si, { description: e.target.value })} /></label>
      <label>Quién diligencia<select className={control} value={section.respondent ?? "professional"} onChange={(e) => sectionAt(si, { respondent: e.target.value as Section["respondent"], reusable: e.target.value === "client" ? section.reusable : undefined })}><option value="client">Cliente</option><option value="professional">Profesional</option><option value="reception">Recepción</option></select></label>
      {section.respondent === "client" && !schema.requiresSignature && <label><input type="checkbox" checked={!!section.reusable} onChange={(e) => sectionAt(si, { reusable: e.target.checked })} /> Permitir revisar respuestas de visitas anteriores</label>}
      {section.fields.map((field, fi) => {
        const earlier = fields.slice(0, fields.findIndex((f) => f.key === field.key)).filter((f) => !f.showWhen && !("computed" in f && f.computed) && ["select", "boolean", "text", "number"].includes(f.type));
        const source = earlier.find((f) => f.key === field.showWhen?.field);
        const prefill = SOURCES.filter((s) => s.types.includes(field.type));
        return <div key={field.key} className="surface-50 border-round p-3 flex flex-column gap-3">
          <div className="flex flex-wrap gap-2 align-items-center"><strong>Pregunta {fi + 1}</strong><Button type="button" text size="small" disabled={fi === 0} label="Subir" onClick={() => sectionAt(si, { fields: move(section.fields, fi, -1) })} /><Button type="button" text size="small" disabled={fi === section.fields.length - 1} label="Bajar" onClick={() => sectionAt(si, { fields: move(section.fields, fi, 1) })} /><Button type="button" text severity="danger" size="small" label="Quitar" onClick={() => sectionAt(si, { fields: section.fields.filter((_, i) => i !== fi) })} /></div>
          <div className="grid! grid-cols-1! gap-3 md:grid-cols-2!">
            <label>Pregunta<InputText className="w-full" value={field.label} onChange={(e) => fieldAt(si, fi, { ...field, label: e.target.value })} required /></label>
            <label>Tipo<select className={control} value={field.type} onChange={(e) => fieldAt(si, fi, changeType(field, e.target.value as Field["type"]))}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></label>
          </div>
          <label>Ayuda<InputText className="w-full" value={field.help ?? ""} onChange={(e) => fieldAt(si, fi, { ...field, help: e.target.value })} /></label>
          <div className="flex flex-wrap gap-4"><label><input type="checkbox" checked={!!field.required} onChange={(e) => fieldAt(si, fi, { ...field, required: e.target.checked })} /> Obligatoria</label><label><input type="checkbox" checked={field.width === "full"} onChange={(e) => fieldAt(si, fi, { ...field, width: e.target.checked ? "full" : "half" })} /> Ancho completo</label></div>
          {prefill.length > 0 && <label>Precargar desde<select className={control} value={field.prefill ?? ""} onChange={(e) => fieldAt(si, fi, { ...field, prefill: (e.target.value || undefined) as PrefillSource | undefined })}><option value="">Sin precarga</option>{prefill.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></label>}
          {(field.type === "select" || field.type === "checkgroup") && <label>Opciones (una por línea)<InputTextarea className="w-full" rows={4} value={field.options.join("\n")} onChange={(e) => fieldAt(si, fi, { ...field, options: e.target.value.split("\n") })} /></label>}
          {field.type === "yesno" && <label>Filas Sí/No (una por línea)<InputTextarea className="w-full" value={field.rows.join("\n")} onChange={(e) => fieldAt(si, fi, { ...field, rows: e.target.value.split("\n") })} /></label>}
          {field.type === "table" && <div className="flex flex-column gap-2"><span>Columnas de la tabla</span>{field.columns.map((column, ci) => <div key={column.key} className="flex gap-2"><InputText aria-label={`Título columna ${ci + 1}`} value={column.label} onChange={(e) => fieldAt(si, fi, { ...field, columns: field.columns.map((c, i) => i === ci ? { ...c, label: e.target.value } : c) })} /><select aria-label={`Tipo columna ${ci + 1}`} className={control} value={column.type ?? "text"} onChange={(e) => fieldAt(si, fi, { ...field, columns: field.columns.map((c, i) => i === ci ? { ...c, type: e.target.value as "text" | "number" | "date" } : c) })}><option value="text">Texto</option><option value="number">Número</option><option value="date">Fecha</option></select><Button type="button" text label="Quitar columna" onClick={() => fieldAt(si, fi, { ...field, columns: field.columns.filter((_, i) => i !== ci) })} /></div>)}<Button type="button" outlined label="Agregar columna" onClick={() => fieldAt(si, fi, { ...field, columns: [...field.columns, { key: `col_${crypto.randomUUID().replaceAll("-", "")}`, label: "Nueva columna" }] })} /></div>}
          {field.type === "photos" && <label>Máximo de fotos<input className={control} type="number" min={1} max={20} value={field.max ?? 12} onChange={(e) => fieldAt(si, fi, { ...field, max: Number(e.target.value) })} /></label>}
          <label>Mostrar pregunta cuando<select className={control} value={field.showWhen?.field ?? ""} onChange={(e) => {
            const parent = earlier.find((f) => f.key === e.target.value);
            fieldAt(si, fi, { ...field, showWhen: parent ? { field: parent.key, equals: parent.type === "boolean" ? true : parent.type === "number" ? 0 : parent.type === "select" ? (parent.options[0] ?? "") : "" } : undefined });
          }}><option value="">Siempre visible</option>{earlier.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</select></label>
          {source && field.showWhen && <label>La respuesta es{source.type === "select" || source.type === "boolean"
            ? <select className={control} value={String(field.showWhen.equals)} onChange={(e) => fieldAt(si, fi, { ...field, showWhen: { ...field.showWhen!, equals: source.type === "boolean" ? e.target.value === "true" : e.target.value } })}>{(source.type === "boolean" ? ["true", "false"] : source.options).map((o) => <option key={o} value={o}>{source.type === "boolean" ? o === "true" ? "Marcada" : "Sin marcar" : o}</option>)}</select>
            : <input className={control} type={source.type === "number" ? "number" : "text"} value={String(field.showWhen.equals)} onChange={(e) => fieldAt(si, fi, { ...field, showWhen: { ...field.showWhen!, equals: source.type === "number" ? Number(e.target.value) : e.target.value } })} />}</label>}
        </div>;
      })}
      <Button type="button" outlined label="Agregar pregunta" onClick={() => sectionAt(si, { fields: [...section.fields, { key: `campo_${crypto.randomUUID().replaceAll("-", "")}`, label: "Nueva pregunta", type: "text" }] })} />
    </fieldset>)}
    <Button type="button" outlined label="Agregar sección" onClick={() => update({ ...schema, sections: [...schema.sections, { id: `seccion_${crypto.randomUUID().replaceAll("-", "")}`, title: "Nueva sección", respondent: "professional", fields: [] }] })} />
    {error && <p role="alert" className="text-red-600">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button type="submit" loading={pending} label={template ? "Guardar cambios" : "Crear plantilla"} /><Button type="button" outlined label={preview ? "Cerrar vista previa" : "Vista previa"} onClick={() => { setPreview(!preview); setPreviewValues(initialValues(schema)); }} /></div>
    {template && <p className="text-sm text-color-secondary">Los cambios se aplican a registros nuevos. Los registros con revisión guardada conservan su contenido.</p>}
    {preview && <section className="border-1 border-round p-4"><h3>Vista previa interactiva</h3><p>Los datos de esta prueba no se guardan.</p><Button type="button" text label="Probar precarga con cliente de ejemplo" onClick={() => setPreviewValues({ ...initialValues(schema), ...prefillValues(schema, { name: "Cliente de ejemplo", documentId: "123456", dob: "1990-01-15", phone: "3000000000", email: "cliente@example.com", address: "Dirección de ejemplo" }) })} /><FormRendererV2 preview schema={schema} values={previewValues} onChange={setPreviewValues} /></section>}
  </form>;
}
