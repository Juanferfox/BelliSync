"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavGroup } from "./sidebar-nav";

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * Navegación horizontal estilo AgendaPro: cada grupo es un dropdown y los
 * grupos de un solo item son links directos. Libera todo el ancho de la
 * pantalla para el contenido (clave para la agenda).
 */
export function TopNav({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);

  // Cerrar al navegar.
  useEffect(() => setOpen(null), [pathname]);

  // Cerrar al hacer click fuera o presionar Escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpen(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <nav ref={navRef} className="flex items-center gap-0.5">
      {groups.map((g) => {
        const groupActive = g.items.some((i) => isActive(pathname, i.href));

        // Grupo de un solo item → link directo (ej. Inicio).
        if (g.items.length === 1) {
          const item = g.items[0]!;
          return (
            <Link
              key={g.key}
              href={item.href}
              className={`rounded-lg px-3 py-2 text-sm font-semibold no-underline transition-colors ${
                groupActive
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
              }`}
            >
              {g.label}
            </Link>
          );
        }

        const isOpen = open === g.key;
        return (
          <div key={g.key} className="relative">
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : g.key)}
              aria-expanded={isOpen}
              className={`flex cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-transparent px-3 py-2 text-sm font-semibold transition-colors ${
                groupActive || isOpen
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
              }`}
            >
              {g.label}
              <i
                className={`pi pi-chevron-down text-[10px] transition-transform ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {isOpen && (
              <div
                className="
                  absolute left-0 top-full z-50 mt-1 min-w-[220px]
                  overflow-hidden rounded-xl border border-border/70
                  bg-card shadow-[0_12px_32px_rgba(0,0,0,0.12)]
                "
              >
                {g.items.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`block px-4 py-2.5 text-sm font-medium no-underline transition-colors ${
                        active
                          ? "bg-primary/10 text-primary"
                          : "text-foreground hover:bg-primary/10 hover:text-primary"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
