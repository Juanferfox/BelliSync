"use client";

import type { CSSProperties } from "react";

/**
 * Bloque gris "No disponible" (fuera del horario laboral o time-off).
 * Patrón rayado sutil, no interactivo para crear citas.
 */
export function UnavailableBlock({
  style,
  label,
  reason,
}: {
  style: CSSProperties;
  label: string;
  reason?: string | null;
}) {
  const showLabel = typeof style.height === "number" && style.height >= 28;
  return (
    <div
      style={{
        ...style,
        backgroundImage:
          "repeating-linear-gradient(45deg, transparent, transparent 6px, rgba(0,0,0,0.03) 6px, rgba(0,0,0,0.03) 12px)",
      }}
      className="absolute inset-x-0 z-0 bg-gray-100 dark:bg-gray-800/40"
      data-unavailable="true"
      aria-hidden="true"
    >
      {showLabel && (
        <p className="m-0 truncate px-2 pt-1 text-[10px] font-medium text-muted-foreground">
          {reason || label}
        </p>
      )}
    </div>
  );
}
