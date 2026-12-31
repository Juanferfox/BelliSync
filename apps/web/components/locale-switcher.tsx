"use client";

import { setLocale } from "@/app/actions/locale";
import type { Locale } from "@/lib/locale";

export function LocaleSwitcher({ current }: { current: Locale }) {
  return (
    <div className="flex gap-1 text-xs">
      <button
        onClick={() => setLocale("es")}
        className={`px-2 py-1 rounded transition-colors ${
          current === "es"
            ? "bg-primary text-primary-foreground font-semibold"
            : "hover:bg-accent hover:text-accent-foreground text-muted-foreground"
        }`}
      >
        ES
      </button>
      <button
        onClick={() => setLocale("en")}
        className={`px-2 py-1 rounded transition-colors ${
          current === "en"
            ? "bg-primary text-primary-foreground font-semibold"
            : "hover:bg-accent hover:text-accent-foreground text-muted-foreground"
        }`}
      >
        EN
      </button>
    </div>
  );
}
