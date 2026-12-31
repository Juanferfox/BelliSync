"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/lib/locale";

function readLocaleCookie(): Locale | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|;\s*)locale=(es|en)/);
  return (m?.[1] as Locale) ?? null;
}

/**
 * Locale en cliente para pantallas sin sesión (sign-in/register). Prioriza la
 * cookie elegida; si no hay, usa el idioma del navegador. Persiste la elección
 * en la cookie para que la app abra en ese idioma tras iniciar sesión.
 */
export function useClientLocale(): [Locale, (l: Locale) => void] {
  const [locale, setLocaleState] = useState<Locale>("es");

  useEffect(() => {
    const cookie = readLocaleCookie();
    if (cookie) {
      setLocaleState(cookie);
    } else if (navigator.language?.toLowerCase().startsWith("en")) {
      setLocaleState("en");
    }
  }, []);

  const setLocale = (l: Locale) => {
    document.cookie = `locale=${l};path=/;max-age=${60 * 60 * 24 * 365};samesite=lax`;
    setLocaleState(l);
  };

  return [locale, setLocale];
}

export function AuthLangSwitcher({
  locale,
  onChange,
}: {
  locale: Locale;
  onChange: (l: Locale) => void;
}) {
  return (
    <div className="flex gap-1 rounded-full p-1 text-xs" style={{ backgroundColor: "color-mix(in srgb, var(--surface-section) 80%, transparent)" }}>
      {(["es", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => onChange(l)}
          className={`rounded-full px-3 py-1 font-bold transition-colors ${
            locale === l ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
          style={locale === l ? { backgroundColor: "var(--primary-color)", color: "white" } : undefined}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
