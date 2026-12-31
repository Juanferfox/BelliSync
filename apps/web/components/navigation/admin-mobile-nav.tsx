"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Sidebar } from "@/lib/primereact";
import LogoutButton from "@/components/auth/logout-button";

type AdminNavItem = Readonly<{
  label: string;
  url: string;
}>;

export function AdminMobileNav({
  email,
  items,
}: {
  email: string;
  items: readonly AdminNavItem[];
}) {
  const [visible, setVisible] = useState(false);

  return (
    <>
      <Button
        type="button"
        icon="pi pi-bars"
        text
        rounded
        aria-label="Abrir navegación de administración"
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
            <p className="m-0 text-lg font-bold text-primary">BelliSync Admin</p>
            <p className="mt-1 text-xs text-muted-foreground">{email}</p>
          </div>
          <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
            {items.map((item) => (
              <Link
                key={item.url}
                href={item.url}
                className="rounded-md px-3 py-2 text-sm no-underline transition-colors hover:bg-accent hover:text-accent-foreground"
                onClick={() => setVisible(false)}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="border-t pt-3">
            <LogoutButton />
          </div>
        </div>
      </Sidebar>
    </>
  );
}

