"use client";

import { useMemo, useState } from "react";
import {
  Button,
  Checkbox,
  Dropdown,
  InputNumber,
  InputSwitch,
  InputText,
  InputTextarea,
  RadioButton,
} from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { PhotosField } from "@/components/forms/photos-field";
import { isEmptyValue, sanitizeValues, visibleFields } from "@/lib/form-schema";
import type {
  Field,
  FormSchemaV2,
  FormValues,
  PhotoRef,
  TableValue,
  YesNoValue,
} from "@/lib/form-schema";

/**
 * Renderiza un schema v2 completo: secciones, grupos de casillas, rejillas
 * Sí/No, tablas que crecen y fotos. Es el mismo componente para llenar una
 * historia clínica nueva y para editar una existente.
 */
export function FormRendererV2({
  schema,
  values,
  onChange,
  disabled = false,
  progressive = false,
  actorRole,
  preview = false,
}: {
  schema: FormSchemaV2;
  values: FormValues;
  onChange: (next: FormValues) => void;
  disabled?: boolean;
  progressive?: boolean;
  actorRole?: string;
  preview?: boolean;
}) {
  const [step, setStep] = useState(0);
  const [editingPrefill, setEditingPrefill] = useState<string[]>([]);
  const [stepError, setStepError] = useState("");
  const safe = useMemo(() => sanitizeValues(schema, values), [schema, values]);
  const visible = useMemo(() => new Set(visibleFields(schema, values).map((field) => field.key)), [schema, values]);
  const sections = schema.sections.filter((section) => section.description || section.fields.some((field) => visible.has(field.key)));
  const currentStep = Math.min(step, Math.max(sections.length - 1, 0));
  const useSteps = progressive && sections.length > 1;
  const respondentLabels = { client: "Responde el cliente", professional: "Responde el profesional", reception: "Completa recepción" };
  const set = (key: string, value: FormValues[string]) => {
    onChange({ ...values, [key]: value });
    setStepError("");
  };

  const nextStep = () => {
    const currentSection = sections[currentStep];
    const protectedSection = actorRole === "reception" && currentSection?.respondent === "professional";
    const missing = (protectedSection ? [] : currentSection?.fields ?? []).filter((field) => visible.has(field.key) && field.required && isEmptyValue(field, safe[field.key]));
    if (missing.length) {
      setStepError(`Completa los campos obligatorios: ${missing.map((field) => field.label).join(", ")}.`);
      return;
    }
    setStepError("");
    setStep(currentStep + 1);
  };

  return (
    <div className="flex flex-column gap-6">
      {useSteps && (
        <div aria-live="polite">
          <p className="m-0 mb-2 text-sm text-color-secondary">Paso {currentStep + 1} de {sections.length} · {sections[currentStep]?.title}</p>
          <progress className="w-full" value={currentStep + 1} max={sections.length} aria-label="Progreso del formulario" />
        </div>
      )}
      {sections.filter((_, index) => !useSteps || index === currentStep).map((section) => {
        const protectedSection = actorRole === "reception" && section.respondent === "professional";
        const sectionDisabled = disabled || protectedSection;
        const fields = section.fields.filter((field) => visible.has(field.key));
        const prefilled = !protectedSection && (!disabled || progressive) && !editingPrefill.includes(section.id)
          ? fields.filter((field) => field.prefill && !isEmptyValue(field, values[field.key])) : [];
        const compactKeys = new Set(prefilled.map((field) => field.key));
        return (
        <section key={section.id}>
          <h3 className="m-0 mb-1 text-base font-bold text-primary">{section.title}</h3>
          {section.respondent && <p className="m-0 mb-2 text-xs font-medium text-color-secondary">{respondentLabels[section.respondent]}</p>}
          {section.description && (
            <p className="m-0 mb-3 whitespace-pre-wrap text-sm text-color-secondary">{section.description}</p>
          )}
          {prefilled.length > 0 && (
            <div className="mb-4 rounded-xl border border-border bg-muted/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">Datos autocompletados · revisa que estén correctos</span>
                <Button type="button" text size="small" label="Editar datos" disabled={disabled} onClick={() => setEditingPrefill((ids) => [...ids, section.id])} />
              </div>
              <dl className="m-0 grid! grid-cols-1! gap-2 md:grid-cols-2!">
                {prefilled.map((field) => <div key={field.key}><dt className="text-xs text-color-secondary">{field.label}</dt><dd className="m-0 text-sm">{String(values[field.key])}</dd></div>)}
              </dl>
            </div>
          )}
          <div className="grid! grid-cols-1! gap-4 md:grid-cols-2!">
            {fields.filter((field) => !compactKeys.has(field.key)).map((field) => (
              <FieldControl
                key={field.key}
                field={field}
                values={values}
                onSet={set}
                disabled={sectionDisabled}
                preview={preview}
              />
            ))}
          </div>
        </section>
        );
      })}
      {stepError && <p role="alert" className="m-0 text-sm text-red-600">{stepError}</p>}
      {useSteps && <div className="flex justify-between gap-3">
        <Button type="button" outlined label="Anterior" disabled={disabled || currentStep === 0} onClick={() => { setStepError(""); setStep(currentStep - 1); }} />
        {currentStep < sections.length - 1
          ? <Button type="button" label="Continuar" icon="pi pi-arrow-right" iconPos="right" disabled={disabled} onClick={nextStep} />
          : <span className="self-center text-sm text-color-secondary">Último paso · guarda o firma al terminar</span>}
      </div>}
    </div>
  );
}

function FieldControl({
  field,
  values,
  onSet,
  disabled,
  preview,
}: {
  field: Field;
  values: FormValues;
  onSet: (key: string, value: FormValues[string]) => void;
  disabled: boolean;
  preview: boolean;
}) {
  const span = field.width === "full" ? "md:col-span-2!" : "";
  const id = `f-${field.key}`;
  const label = `${field.label}${field.required ? " *" : ""}`;

  // Campos anchos con UI propia — se dibujan sin el wrapper de FormField.
  if (field.type === "checkgroup") {
    return (
      <div className={span}>
        <CheckGroup field={field} values={values} onSet={onSet} disabled={disabled} />
      </div>
    );
  }
  if (field.type === "yesno") {
    return (
      <div className={span}>
        <YesNoGrid field={field} values={values} onSet={onSet} disabled={disabled} />
      </div>
    );
  }
  if (field.type === "table") {
    return (
      <div className={span}>
        <EditableTable field={field} values={values} onSet={onSet} disabled={disabled} />
      </div>
    );
  }
  if (field.type === "photos") {
    return (
      <div className={span}>
        <PhotosField
          label={field.label}
          max={field.max ?? 12}
          value={(values[field.key] as PhotoRef[]) ?? []}
          onChange={(next) => onSet(field.key, next)}
          disabled={disabled || preview}
        />
      </div>
    );
  }
  if (field.type === "boolean") {
    return (
      <label
        className={`flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2 ${span || "md:col-span-2!"}`}
      >
        <span className="text-sm font-medium">{label}</span>
        <InputSwitch
          checked={!!values[field.key]}
          disabled={disabled}
          onChange={(e) => onSet(field.key, !!e.value)}
        />
      </label>
    );
  }

  return (
    <div className={field.type === "textarea" ? "md:col-span-2!" : span}>
      <FormField label={label} htmlFor={id} helpText={field.help}>
        <ScalarInput field={field} values={values} onSet={onSet} disabled={disabled} id={id} />
      </FormField>
    </div>
  );
}

function ScalarInput({
  field,
  values,
  onSet,
  disabled,
  id,
}: {
  field: Extract<Field, { type: "text" | "textarea" | "number" | "date" | "time" | "email" | "phone" | "select" }>;
  values: FormValues;
  onSet: (key: string, value: FormValues[string]) => void;
  disabled: boolean;
  id: string;
}) {
  const raw = values[field.key];

  // IMC (u otro calculado) — solo lectura, derivado de otros campos.
  const computed = useMemo(() => {
    if (field.type !== "number" || !("computed" in field) || !field.computed) return null;
    const [pesoKey, tallaKey] = field.computed.from;
    const peso = Number(values[pesoKey]);
    const tallaCm = Number(values[tallaKey]);
    if (!Number.isFinite(peso) || !Number.isFinite(tallaCm) || peso <= 0 || tallaCm <= 0) return "";
    const m = tallaCm / 100;
    return (peso / (m * m)).toFixed(1);
  }, [field, values]);

  if (computed !== null) {
    return (
      <InputText
        id={id}
        value={computed}
        readOnly
        disabled={disabled}
        placeholder="—"
        className="w-full"
      />
    );
  }

  if (field.type === "select") {
    return (
      <Dropdown
        inputId={id}
        value={(raw as string) || null}
        options={field.options.map((o) => ({ label: o, value: o }))}
        onChange={(e) => onSet(field.key, e.value ?? "")}
        placeholder="—"
        showClear
        disabled={disabled}
        className="w-full"
      />
    );
  }

  if (field.type === "textarea") {
    return (
      <InputTextarea
        id={id}
        value={(raw as string) ?? ""}
        onChange={(e) => onSet(field.key, e.target.value)}
        rows={3}
        autoResize
        disabled={disabled}
        placeholder={field.placeholder ?? ""}
        className="w-full"
      />
    );
  }

  if (field.type === "number") {
    return (
      <InputNumber
        inputId={id}
        value={raw === "" || raw == null ? null : Number(raw)}
        onValueChange={(e) => onSet(field.key, e.value ?? "")}
        disabled={disabled}
        minFractionDigits={0}
        maxFractionDigits={2}
        className="w-full"
      />
    );
  }

  const htmlType =
    field.type === "date" ? "date"
    : field.type === "time" ? "time"
    : field.type === "email" ? "email"
    : field.type === "phone" ? "tel"
    : "text";

  return (
    <InputText
      id={id}
      type={htmlType}
      value={(raw as string) ?? ""}
      onChange={(e) => onSet(field.key, e.target.value)}
      disabled={disabled}
      placeholder={"placeholder" in field ? (field.placeholder ?? "") : ""}
      className="w-full"
    />
  );
}

/** Grupo de casillas en varias columnas — antecedentes, procedimientos. */
function CheckGroup({
  field,
  values,
  onSet,
  disabled,
}: {
  field: Extract<Field, { type: "checkgroup" }>;
  values: FormValues;
  onSet: (key: string, value: FormValues[string]) => void;
  disabled: boolean;
}) {
  const selected = (values[field.key] as string[]) ?? [];

  const toggle = (option: string) => {
    const next = selected.includes(option)
      ? selected.filter((o) => o !== option)
      : [...selected, option];
    onSet(field.key, next);
  };

  return (
    <fieldset className="m-0 rounded-xl border border-border p-3">
      <legend className="px-1 text-xs font-medium">
        {field.label}
        {field.required && " *"}
      </legend>
      <div className="grid! grid-cols-1! gap-2 sm:grid-cols-2! lg:grid-cols-3!">
        {field.options.map((option) => {
          const oid = `${field.key}-${option}`;
          return (
            <label
              key={option}
              htmlFor={oid}
              className="flex cursor-pointer items-center gap-2 text-sm"
            >
              <Checkbox
                inputId={oid}
                checked={selected.includes(option)}
                disabled={disabled}
                onChange={() => toggle(option)}
              />
              <span>{option}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Rejilla de preguntas con respuesta Sí / No. */
function YesNoGrid({
  field,
  values,
  onSet,
  disabled,
}: {
  field: Extract<Field, { type: "yesno" }>;
  values: FormValues;
  onSet: (key: string, value: FormValues[string]) => void;
  disabled: boolean;
}) {
  const answers = (values[field.key] as YesNoValue) ?? {};

  const setRow = (row: string, answer: "si" | "no") => {
    // Volver a tocar la misma opción la deselecciona.
    const next: YesNoValue = { ...answers, [row]: answers[row] === answer ? "" : answer };
    onSet(field.key, next);
  };

  return (
    <fieldset className="m-0 rounded-xl border border-border p-3">
      <legend className="px-1 text-xs font-medium">
        {field.label}
        {field.required && " *"}
      </legend>
      <div className="flex flex-column">
        {field.rows.map((row, i) => (
          <div
            key={row}
            className={`flex flex-wrap items-center justify-between gap-3 py-2 ${
              i > 0 ? "border-t border-border" : ""
            }`}
          >
            <span className="min-w-0 flex-1 text-sm">{row}</span>
            <div className="flex items-center gap-4">
              {(["si", "no"] as const).map((opt) => {
                const rid = `${field.key}-${i}-${opt}`;
                return (
                  <label key={opt} htmlFor={rid} className="flex cursor-pointer items-center gap-1.5 text-sm">
                    <RadioButton
                      inputId={rid}
                      name={`${field.key}-${i}`}
                      checked={answers[row] === opt}
                      disabled={disabled}
                      onChange={() => setRow(row, opt)}
                    />
                    <span>{opt === "si" ? "Sí" : "No"}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

/** Tabla editable con filas que el usuario agrega o elimina. */
function EditableTable({
  field,
  values,
  onSet,
  disabled,
}: {
  field: Extract<Field, { type: "table" }>;
  values: FormValues;
  onSet: (key: string, value: FormValues[string]) => void;
  disabled: boolean;
}) {
  const rows = ((values[field.key] as TableValue) ?? []).length
    ? (values[field.key] as TableValue)
    : [Object.fromEntries(field.columns.map((c) => [c.key, ""]))];

  const setCell = (rowIdx: number, colKey: string, value: string) => {
    const next = rows.map((r, i) => (i === rowIdx ? { ...r, [colKey]: value } : r));
    onSet(field.key, next);
  };

  const addRow = () => {
    onSet(field.key, [...rows, Object.fromEntries(field.columns.map((c) => [c.key, ""]))]);
  };

  const removeRow = (rowIdx: number) => {
    const next = rows.filter((_, i) => i !== rowIdx);
    onSet(
      field.key,
      next.length ? next : [Object.fromEntries(field.columns.map((c) => [c.key, ""]))],
    );
  };

  return (
    <fieldset className="m-0 rounded-xl border border-border p-3">
      <legend className="px-1 text-xs font-medium">
        {field.label}
        {field.required && " *"}
      </legend>

      <div className="min-w-0 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              {field.columns.map((col) => (
                <th
                  key={col.key}
                  className="whitespace-nowrap border-b border-border px-2 py-1.5 text-left text-xs font-bold"
                >
                  {col.label}
                </th>
              ))}
              <th className="w-[2.5rem] border-b border-border" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                {field.columns.map((col) => (
                  <td key={col.key} className="border-b border-border px-1 py-1">
                    <InputText
                      type={col.type === "date" ? "date" : col.type === "number" ? "number" : "text"}
                      value={row[col.key] ?? ""}
                      disabled={disabled}
                      onChange={(e) => setCell(rowIdx, col.key, e.target.value)}
                      className="w-full"
                      style={{ minWidth: col.type === "date" ? "9rem" : "6rem" }}
                    />
                  </td>
                ))}
                <td className="border-b border-border px-1 py-1 text-center">
                  <Button
                    type="button"
                    text
                    severity="danger"
                    icon="pi pi-times"
                    disabled={disabled}
                    aria-label="Eliminar fila"
                    onClick={() => removeRow(rowIdx)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-2">
        <Button
          type="button"
          outlined
          size="small"
          icon="pi pi-plus"
          label="Agregar fila"
          disabled={disabled}
          onClick={addRow}
        />
      </div>
    </fieldset>
  );
}
