"use client";

import { usePathname, useRouter } from "next/navigation";
import { Button, Calendar } from "@/lib/primereact";

/**
 * Navegación por mes vía ?month=YYYY-MM. Flechas para mes anterior/siguiente y
 * un calendario en vista de meses para saltar a cualquier periodo.
 */
export function MonthPicker({
  ym,
  prevYm,
  nextYm,
  isCurrent,
}: {
  ym: string; // YYYY-MM
  prevYm: string;
  nextYm: string;
  isCurrent: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const go = (target: string) => router.push(`${pathname}?month=${target}`);

  const [year, month] = ym.split("-").map(Number) as [number, number];
  const value = new Date(year, month - 1, 1);

  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        icon="pi pi-chevron-left"
        outlined
        size="small"
        aria-label="Mes anterior"
        className="size-9!! p-0!"
        onClick={() => go(prevYm)}
      />

      <Calendar
        value={value}
        onChange={(e) => {
          const d = e.value as Date | null;
          if (!d) return;
          go(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
        }}
        view="month"
        // Formato numérico a propósito: el nombre del mes depende del locale de
        // PrimeReact, que se registra en un efecto del cliente — renderizarlo
        // aquí provocaría un desajuste de hidratación. El mes en palabras ya
        // está en el subtítulo de la página.
        dateFormat="mm/yy"
        showIcon
        readOnlyInput
        className="w-40"
      />

      <Button
        type="button"
        icon="pi pi-chevron-right"
        outlined
        size="small"
        aria-label="Mes siguiente"
        className="size-9!! p-0!"
        disabled={isCurrent}
        onClick={() => go(nextYm)}
      />

      {!isCurrent && (
        <Button
          type="button"
          label="Mes actual"
          text
          size="small"
          onClick={() => router.push(pathname)}
        />
      )}
    </div>
  );
}
