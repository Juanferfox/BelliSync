/**
 * Motor de formularios v2.
 *
 * v1 (consentimientos) era un JSON Schema plano: `properties` de string/number/
 * boolean. Sirve para un consentimiento de una página, pero no para una historia
 * clínica, que necesita secciones, grupos de casillas, rejillas Sí/No, tablas
 * que crecen sesión a sesión y fotos de antes/después.
 *
 * v2 es un superconjunto: las plantillas v1 se normalizan a v2 en lectura
 * (`normalizeSchema`), así un solo renderer y un solo generador de PDF cubren
 * ambas. No hay que migrar datos viejos.
 */

export type FieldWidth = "half" | "full";

export type TableColumn = {
  key: string;
  label: string;
  /** `number` y `date` solo cambian el teclado/validación del input. */
  type?: "text" | "number" | "date";
  /** `money` formatea la celda con separador de miles en el PDF. */
  format?: "money";
};

/**
 * De dónde se precarga un campo. Evita volver a escribir a mano lo que el
 * sistema ya sabe del cliente. `today` sirve para fechas de valoración.
 */
export type PrefillSource =
  | "client.name"
  | "client.document"
  | "client.dob"
  | "client.age"
  | "client.phone"
  | "client.email"
  | "client.address"
  | "today";

type BaseField = {
  key: string;
  label: string;
  required?: boolean;
  /** Ancho en la grilla de 2 columnas. Por defecto `half`. */
  width?: FieldWidth;
  help?: string;
  /** Origen del valor inicial cuando el campo está vacío. */
  prefill?: PrefillSource;
  showWhen?: { field: string; equals: string | number | boolean };
};

export type Field =
  | (BaseField & {
      type: "text" | "textarea" | "number" | "date" | "time" | "email" | "phone";
      placeholder?: string;
      /**
       * Campo calculado, de solo lectura. `imc` = peso(kg) / talla(m)².
       * `from` son las claves de los campos origen, en ese orden.
       */
      computed?: { formula: "imc"; from: [string, string] };
      /** `money` formatea el valor con separador de miles en el PDF. */
      format?: "money";
    })
  | (BaseField & { type: "select"; options: string[] })
  | (BaseField & { type: "boolean" })
  /** Grupo de casillas — antecedentes, procedimientos, recomendaciones. */
  | (BaseField & { type: "checkgroup"; options: string[] })
  /** Rejilla de filas con respuesta Sí/No — hábitos del paciente. */
  | (BaseField & { type: "yesno"; rows: string[] })
  /** Tabla con filas que el usuario agrega — medidas, sesiones. */
  | (BaseField & { type: "table"; columns: TableColumn[]; minRows?: number })
  /** Fotos antes/después, guardadas en R2 privado. */
  | (BaseField & { type: "photos"; max?: number });

export type Section = {
  id: string;
  title: string;
  description?: string;
  respondent?: "client" | "professional" | "reception";
  /** Copia de antecedentes anteriores solo tras confirmación explícita. */
  reusable?: boolean;
  fields: Field[];
};

export type FormSchemaV2 = {
  version: 2;
  sections: Section[];
  /**
   * `true` → el documento se firma y queda cerrado en solo lectura
   * (consentimientos: la firma es su razón de ser).
   * `false`/ausente → documento vivo, editable indefinidamente
   * (historias clínicas: el control de medidas crece sesión a sesión).
   */
  requiresSignature?: boolean;
  signatureRoles?: ("client" | "professional" | "guardian" | "supervisor")[];
  revision?: number;
};

/** Formato legacy — sigue existiendo en plantillas ya creadas. */
export type FormSchemaV1 = {
  type?: string;
  properties?: Record<
    string,
    {
      type: "string" | "number" | "boolean";
      title?: string;
      format?: "textarea" | "text";
      placeholder?: string;
    }
  >;
  required?: string[];
};

export type AnyFormSchema = FormSchemaV1 | FormSchemaV2;

/** Referencia a una foto subida a R2 privado. */
export type PhotoRef = {
  /** Key del objeto en R2. Siempre bajo `tenants/<tenantId>/`. */
  key: string;
  caption?: string;
  /** `before` | `after` | `other` — para agrupar en el PDF. */
  kind?: "before" | "after" | "other";
  uploadedAt?: string;
};

/** Rejilla Sí/No: `{ "¿Fuma?": "si" }`. */
export type YesNoValue = Record<string, "si" | "no" | "">;
/** Tabla: una fila por objeto, claves = `column.key`. */
export type TableValue = Record<string, string>[];

export type FieldValue =
  | string
  | number
  | boolean
  | string[]
  | YesNoValue
  | TableValue
  | PhotoRef[]
  | null
  | undefined;

export type FormValues = Record<string, FieldValue>;

/* ────────────────────────────────────────────────────────────────────────── */

export function isV2(schema: AnyFormSchema | null | undefined): schema is FormSchemaV2 {
  return !!schema && (schema as FormSchemaV2).version === 2 && Array.isArray((schema as FormSchemaV2).sections);
}

/**
 * Devuelve siempre un schema v2. Una plantilla v1 se convierte en una única
 * sección con sus campos planos, de modo que el renderer y el PDF no tengan
 * que conocer el formato viejo.
 */
export function normalizeSchema(
  schema: AnyFormSchema | null | undefined,
  fallbackTitle = "Datos",
): FormSchemaV2 {
  if (isV2(schema)) return schema;

  const v1 = (schema ?? {}) as FormSchemaV1;
  const required = new Set(v1.required ?? []);
  const fields: Field[] = Object.entries(v1.properties ?? {}).map(([key, def]) => {
    const base = {
      key,
      label: def.title ?? key,
      required: required.has(key),
    };
    if (def.type === "boolean") return { ...base, type: "boolean" as const, width: "full" as const };
    if (def.type === "number") return { ...base, type: "number" as const };
    if (def.format === "textarea")
      return { ...base, type: "textarea" as const, width: "full" as const, placeholder: def.placeholder };
    return { ...base, type: "text" as const, placeholder: def.placeholder };
  });

  return {
    version: 2,
    sections: [{ id: "main", title: fallbackTitle, fields }],
    // Las plantillas v1 son consentimientos: siempre se firman y se cierran.
    requiresSignature: true,
  };
}

/** Todos los campos del schema, en orden, ignorando las secciones. */
export function allFields(schema: FormSchemaV2): Field[] {
  return schema.sections.flatMap((s) => s.fields);
}

export function isFieldVisible(field: Field, values: FormValues): boolean {
  return !field.showWhen || (
    Object.prototype.hasOwnProperty.call(values, field.showWhen.field) &&
    values[field.showWhen.field] === field.showWhen.equals
  );
}

/** Usa datos saneados para que una respuesta oculta anterior no active otra. */
export function visibleFields(schema: FormSchemaV2, values: FormValues): Field[] {
  const safe = sanitizeValues(schema, values);
  return allFields(schema).filter((field) => isFieldVisible(field, safe));
}

/** `true` si el valor cuenta como vacío para efectos de `required`. */
export function isEmptyValue(field: Field, value: FieldValue): boolean {
  if (value === undefined || value === null || value === "") return true;
  if (typeof value === "string" && !value.trim()) return true;
  if (field.type === "boolean") return value === false;
  if (Array.isArray(value)) {
    if (value.length === 0) return true;
    // Tablas: se consideran vacías si ninguna fila tiene contenido.
    if (field.type === "table") {
      return (value as TableValue).every((row) =>
        Object.values(row ?? {}).every((cell) => !String(cell ?? "").trim()),
      );
    }
    return false;
  }
  if (field.type === "yesno") {
    return Object.values((value as YesNoValue) ?? {}).every((v) => !v);
  }
  return false;
}

/** Etiquetas de los campos requeridos que quedaron vacíos. */
export function validateRequired(schema: FormSchemaV2, values: FormValues): string[] {
  const safe = sanitizeValues(schema, values);
  return visibleFields(schema, safe)
    .filter((f) => f.required && isEmptyValue(f, safe[f.key]))
    .map((f) => f.label);
}

/** Valor inicial coherente con el tipo de campo. */
export function emptyValueFor(field: Field): FieldValue {
  switch (field.type) {
    case "boolean":
      return false;
    case "checkgroup":
    case "photos":
      return [];
    case "yesno":
      return Object.fromEntries(field.rows.map((r) => [r, ""])) as YesNoValue;
    case "table":
      return Array.from({ length: field.minRows ?? 1 }, () =>
        Object.fromEntries(field.columns.map((c) => [c.key, ""])),
      );
    default:
      return "";
  }
}

/** Valores iniciales para un formulario nuevo. */
export function initialValues(schema: FormSchemaV2): FormValues {
  const out: FormValues = {};
  for (const f of allFields(schema)) out[f.key] = emptyValueFor(f);
  return out;
}

/**
 * Resuelve los campos calculados (hoy solo el IMC) y los escribe en `values`.
 *
 * El renderer los muestra en vivo mientras se escribe, pero ese valor nunca
 * viaja en el formulario: si no se recalcula aquí, el IMC se guardaría vacío y
 * saldría en blanco en el PDF.
 */
export function applyComputed(schema: FormSchemaV2, values: FormValues): FormValues {
  const out = { ...values };

  for (const field of allFields(schema)) {
    if (field.type !== "number" || !("computed" in field) || !field.computed) continue;
    if (!isFieldVisible(field, out)) {
      delete out[field.key];
      continue;
    }

    if (field.computed.formula === "imc") {
      const [pesoKey, tallaKey] = field.computed.from;
      const peso = Number(out[pesoKey]);
      const tallaCm = Number(out[tallaKey]);
      if (Number.isFinite(peso) && Number.isFinite(tallaCm) && peso > 0 && tallaCm > 0) {
        const m = tallaCm / 100;
        out[field.key] = Number((peso / (m * m)).toFixed(1));
      } else {
        out[field.key] = "";
      }
    }
  }

  return out;
}

/**
 * Sanea los valores que llegan del cliente contra el schema: descarta claves
 * desconocidas y fuerza la forma esperada por cada tipo. Evita que se guarde
 * JSON arbitrario en `client_forms.data`.
 */
export function sanitizeValues(
  schema: FormSchemaV2,
  raw: unknown,
  opts: { allowPhotoKey?: (key: string) => boolean } = {},
): FormValues {
  const input = raw !== null && typeof raw === "object" && !Array.isArray(raw)
    ? raw as Record<string, unknown> : {};
  const out: FormValues = {};

  for (const field of allFields(schema)) {
    // Las condiciones solo consultan campos anteriores ya saneados.
    if (!isFieldVisible(field, out)) continue;
    const v = Object.prototype.hasOwnProperty.call(input, field.key) ? input[field.key] : undefined;

    switch (field.type) {
      case "boolean":
        out[field.key] = v === true;
        break;

      case "number": {
        if (v === "" || v === null || v === undefined) out[field.key] = "";
        else {
          const n = typeof v === "number" || typeof v === "string" ? Number(v) : NaN;
          out[field.key] = Number.isFinite(n) ? n : "";
        }
        break;
      }

      case "checkgroup": {
        const allowed = new Set(field.options);
        out[field.key] = Array.isArray(v)
          ? (v as unknown[]).map(String).filter((o) => allowed.has(o))
          : [];
        break;
      }

      case "select": {
        const s = typeof v === "string" ? v : "";
        out[field.key] = field.options.includes(s) ? s : "";
        break;
      }

      case "yesno": {
        const src = (v ?? {}) as Record<string, unknown>;
        out[field.key] = Object.fromEntries(
          field.rows.map((row) => {
            const cell = String(src[row] ?? "");
            return [row, cell === "si" || cell === "no" ? cell : ""];
          }),
        ) as YesNoValue;
        break;
      }

      case "table": {
        const rows = Array.isArray(v) ? (v as unknown[]) : [];
        out[field.key] = rows.slice(0, 200).map((row) => {
          const src = (row ?? {}) as Record<string, unknown>;
          return Object.fromEntries(
            field.columns.map((c) => [c.key, String(src[c.key] ?? "").slice(0, 500)]),
          );
        });
        break;
      }

      case "photos": {
        const list = Array.isArray(v) ? (v as unknown[]) : [];
        const max = field.max ?? 12;
        out[field.key] = list
          .slice(0, max)
          .map((p) => {
            const src = (p ?? {}) as Record<string, unknown>;
            const key = String(src.key ?? "");
            const kind = String(src.kind ?? "other");
            return {
              key,
              caption: String(src.caption ?? "").slice(0, 200),
              kind: (["before", "after", "other"].includes(kind) ? kind : "other") as PhotoRef["kind"],
              uploadedAt: typeof src.uploadedAt === "string" ? src.uploadedAt : undefined,
            };
          })
          // Solo keys del propio tenant — evita referenciar objetos ajenos.
          .filter((p) => p.key && (opts.allowPhotoKey ? opts.allowPhotoKey(p.key) : true));
        break;
      }

      default:
        out[field.key] = typeof v === "string" ? v.slice(0, 5000) : v == null ? "" : String(v).slice(0, 5000);
    }
  }

  return applyComputed(schema, out);
}
