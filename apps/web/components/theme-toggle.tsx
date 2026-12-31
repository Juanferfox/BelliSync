"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "vs-theme";
const THEMES = {
  light: "/themes/lara-light-blue/theme.css",
  dark: "/themes/lara-dark-blue/theme.css",
} as const;

function applyTheme(dark: boolean) {
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.setAttribute("data-theme", dark ? "dark" : "light");
  const link = document.getElementById("prime-theme") as HTMLLinkElement | null;
  if (link) link.href = dark ? THEMES.dark : THEMES.light;
}

/**
 * Toggle light/dark. La preferencia se guarda en localStorage y se aplica
 * antes del primer paint por el script inline de app/layout.tsx (anti-FOUC).
 * Sin preferencia guardada, sigue al sistema (prefers-color-scheme).
 */
export function ThemeToggle() {
  // null hasta montar: evita mismatch de hidratación (el server no sabe el tema).
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggle = () => {
    const next = !(dark ?? false);
    setDark(next);
    applyTheme(next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      /* almacenamiento no disponible */
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      title={dark ? "Modo claro" : "Modo oscuro"}
      className="
        flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full
        sm:size-9
        border border-border/70 bg-transparent text-muted-foreground
        transition-colors hover:bg-primary/10 hover:text-primary
      "
    >
      {/* Hasta montar se muestra el sol para no parpadear */}
      <i className={`pi ${dark ? "pi-sun" : "pi-moon"} text-sm`} />
    </button>
  );
}
