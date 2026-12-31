import { cookies, headers } from "next/headers";

export type Locale = "es" | "en";

/** Idioma preferido del navegador (Accept-Language) → es/en. Default es. */
export function localeFromAcceptLanguage(acceptLanguage: string | null | undefined): Locale {
  const first = (acceptLanguage ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
  return first.startsWith("en") ? "en" : "es";
}

/**
 * Locale activo: la cookie elegida por el usuario tiene prioridad; si no hay,
 * se infiere del idioma del navegador (Accept-Language). Default es.
 */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get("locale")?.value;
  if (value === "en" || value === "es") return value;

  const h = await headers();
  return localeFromAcceptLanguage(h.get("accept-language"));
}
