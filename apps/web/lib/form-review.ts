import type { FormValues } from "@/lib/form-schema";

/** Los defaults del renderer (false/rejillas vacías) no son respuestas persistidas. */
export function copyConfirmedValues(current: FormValues, persisted: FormValues, editedKeys: ReadonlySet<string>, confirmed: FormValues): FormValues {
  const next = { ...current };
  for (const [key, value] of Object.entries(confirmed)) {
    const original = persisted[key];
    if (!editedKeys.has(key) && (original === undefined || original === null || original === "" || (Array.isArray(original) && original.length === 0))) next[key] = value;
  }
  return next;
}
