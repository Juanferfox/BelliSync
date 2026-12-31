import { redirect } from "next/navigation";
import { Menu } from "@/lib/primereact";
import { getSuperAdmin } from "@/lib/super-admin";
import { AdminMobileNav } from "@/components/navigation/admin-mobile-nav";
import LogoutButton from "@/components/auth/logout-button";

const menuItems = [
  { label: "Tenants", icon: "pi pi-building", url: "/admin/tenants" },
  { label: "Crear tenant", icon: "pi pi-plus", url: "/admin/tenants/new" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getSuperAdmin();
  if (!admin) redirect("/sign-in");

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="surface-100 hidden min-h-screen w-15rem lg:flex lg:flex-column">
        <div className="surface-border border-bottom-1 px-3 py-3">
          <span className="text-lg font-bold text-primary">BelliSync Admin</span>
        </div>
        <Menu
          model={menuItems}
          className="border-none flex-1"
          pt={{ root: { className: "w-full surface-100" } }}
        />
        <div className="surface-border border-top-1 p-3">
          <p className="text-xs text-color-secondary mb-2">{admin.email}</p>
          <LogoutButton />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-column">
        <header className="surface-card surface-border border-bottom-1 flex items-center justify-between p-3">
          <div className="lg:hidden">
            <AdminMobileNav email={admin.email} items={menuItems} />
          </div>
          <span className="text-sm text-color-secondary">{admin.email}</span>
        </header>
        <main className="flex-1 p-3">{children}</main>
      </div>
    </div>
  );
}
