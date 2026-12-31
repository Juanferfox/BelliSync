import { calcAge } from "@/lib/date-utils";
import {
  allFields,
  type FormSchemaV2,
  type FormValues,
  type PrefillSource,
} from "@/lib/form-schema";

/**
 * Precarga de formularios con lo que ya sabemos del cliente.
 *
 * Módulo puro: recibe un objeto plano, no una fila de la BD, para poder
 * probarlo y para no atar el motor de formularios al esquema de `clients`.
 */

/** Datos del cliente que pueden alimentar un formulario. */
export type ClientPrefill = {
  name?: string | null;
  documentId?: string | null;
  /** YYYY-MM-DD */
  dob?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
};

/** Valor para cada origen declarado en el schema. `null` = no lo sabemos. */
function resolve(
  source: PrefillSource,
  client: ClientPrefill,
  today: string,
): string | number | null {
  switch (source) {
    case "client.name":
      return client.name?.trim() || null;
    case "client.document":
      return client.documentId?.trim() || null;
    case "client.dob":
      return client.dob || null;
    case "client.age":
      // La edad se deriva de la fecha de nacimiento; no se guarda en `clients`.
      return client.dob ? calcAge(client.dob) : null;
    case "client.phone":
      return client.phone?.trim() || null;
    case "client.email":
      return client.email?.trim() || null;
    case "client.address":
      return client.address?.trim() || null;
    case "today":
      return today;
    default:
      return null;
  }
}

/**
 * Valores de precarga para los campos del schema que declaran `prefill` y de
 * los que sí tenemos dato. Los campos sin `prefill` no aparecen.
 */
export function prefillValues(
  schema: FormSchemaV2,
  client: ClientPrefill,
  opts: { today?: string } = {},
): FormValues {
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  const out: FormValues = {};

  for (const field of allFields(schema)) {
    if (!field.prefill) continue;
    const value = resolve(field.prefill, client, today);
    if (value === null || value === "") continue;
    out[field.key] = value;
  }

  return out;
}

/**
 * Mezcla la precarga con lo ya guardado. Lo guardado SIEMPRE gana: la
 * precarga solo rellena huecos, nunca pisa lo que alguien escribió.
 *
 * Se aplica al abrir el formulario (no solo al crearlo) para que una historia
 * empezada antes de tener este dato también se complete sola.
 */
export function withPrefill(saved: FormValues, prefill: FormValues): FormValues {
  const merged: FormValues = { ...saved };
  for (const [key, value] of Object.entries(prefill)) {
    const current = merged[key];
    if (current === undefined || current === null || current === "") {
      merged[key] = value;
    }
  }
  return merged;
}
