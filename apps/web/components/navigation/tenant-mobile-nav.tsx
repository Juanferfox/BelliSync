"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button, Sidebar } from "@/lib/primereact";
import { LocaleSwitcher } from "@/components/locale-switcher";
import LogoutButton from "@/components/auth/logout-button";
import type { NavGroup } from "@/components/navigation/sidebar-nav";
import type { Locale } from "@/lib/locale";

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + "/");
}

export function TenantMobileNav({
  appName,
  tenantSlug,
  groups,
  locale,
}: {
  appName: string;
  tenantSlug: string;
  groups: readonly NavGroup[];
  locale: Locale;
}) {
  const [visible, setVisible] = useState(false);
  const pathname = usePathname();

  // Sólo el grupo de la ruta activa arranca abierto: el resto queda plegado
  // para que el menú quepa sin scroll largo.
  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const g of groups) {
      init[g.key] = g.items.some((i) => isActive(pathname, i.href));
    }
    return init;
  });

  const toggle = (key: string) => setOpen((s) => ({ ...s, [key]: !s[key] }));

  return (
    <>
      <Button
        type="button"
        icon="pi pi-bars"
        text
        rounded
        aria-label="Abrir navegación"
        onClick={() => setVisible(true)}
      />
      <Sidebar
        visible={visible}
        onHide={() => setVisible(false)}
        position="left"
        className="w-20rem max-w-full"
        blockScroll
      >
        <div className="flex h-full flex-col gap-3">
          <div className="border-b pb-3">
            <p className="m-0 text-sm font-semibold">{appName}</p>
            <p className="mt-1 text-xs text-muted-foreground">{tenantSlug}</p>
          </div>

          <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
            {groups.map((g) => {
              const isOpen = open[g.key] ?? false;
              return (
                <div key={g.key}>
                  <button
                    type="button"
                    onClick={() => toggle(g.key)}
                    aria-expanded={isOpen}
                    className="
                      flex w-full items-center justify-between rounded-xl px-3 py-2.5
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
                            onClick={() => setVisible(false)}
                            className={`
                              block rounded-xl px-3 py-2.5 pl-5 text-sm font-medium no-underline transition-all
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

          <div className="flex flex-col gap-2 border-t pt-3">
            <LocaleSwitcher current={locale} />
            <LogoutButton />
          </div>
        </div>
      </Sidebar>
    </>
  );
}
