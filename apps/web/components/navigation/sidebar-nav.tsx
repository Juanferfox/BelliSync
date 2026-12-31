"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string };
export type NavGroup = { key: string; label: string; items: NavItem[] };

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * Sidebar con grupos colapsables (acordeón) para reducir el scroll.
 * El grupo que contiene la ruta activa arranca abierto.
 */
export function SidebarNav({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();

  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const g of groups) {
      init[g.key] = g.items.some((i) => isActive(pathname, i.href));
    }
    return init;
  });

  const toggle = (key: string) =>
    setOpen((s) => ({ ...s, [key]: !s[key] }));

  return (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {groups.map((g) => {
        const isOpen = open[g.key] ?? false;
        return (
          <div key={g.key}>
            <button
              type="button"
              onClick={() => toggle(g.key)}
              className="
                flex w-full items-center justify-between rounded-xl px-3 py-2
                text-xs font-bold uppercase tracking-wide text-muted-foreground
                transition-all hover:bg-primary/10 hover:text-primary
              "
            >
              <span>{g.label}</span>
              <i
                className={`pi pi-chevron-${isOpen ? "down" : "right"} text-[10px]`}
              />
            </button>

            {isOpen && (
              <div className="mb-1 mt-1 space-y-0.5">
                {g.items.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`
                        block rounded-xl px-3 py-2 pl-5 text-sm font-medium transition-all
                        ${
                          active
                            ? "bg-primary/10 text-primary"
                            : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                        }
                      `}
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
