import { notFound } from "next/navigation";
import { getSuperAdmin } from "@/lib/super-admin";
import { db, tenants, tenantSubscriptions } from "@vitalsync/db";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Button } from "@/lib/primereact";
import { TenantsTable } from "./tenants-table";

export default async function AdminTenantsPage() {
  // El layout no protege en navegación RSC: verificar aquí también.
  if (!(await getSuperAdmin())) notFound();
  const rows = await db
    .select({
      id: tenants.id,
      slug: tenants.slug,
      name: tenants.name,
      status: tenants.status,
      createdAt: tenants.createdAt,
      subPlan: tenantSubscriptions.plan,
      subStatus: tenantSubscriptions.status,
      trialEndsAt: tenantSubscriptions.trialEndsAt,
      currentPeriodEnd: tenantSubscriptions.currentPeriodEnd,
    })
    .from(tenants)
    .leftJoin(tenantSubscriptions, eq(tenantSubscriptions.tenantId, tenants.id))
    .orderBy(desc(tenants.createdAt));

  const tableRows = rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    status: r.status ?? "active",
    subPlan: r.subPlan ?? null,
    subStatus: r.subStatus ?? null,
    periodEndLabel: r.currentPeriodEnd
      ? new Date(r.currentPeriodEnd).toLocaleDateString("es-CO")
      : null,
    createdAtLabel: r.createdAt
      ? new Date(r.createdAt).toLocaleDateString("es-CO")
      : "-",
  }));

  return (
    <div>
      <div className="mb-4 flex align-items-center justify-content-between">
        <h1 className="text-2xl font-bold m-0">Tenants</h1>
        <Link href="/admin/tenants/new">
          <Button label="Crear tenant" icon="pi pi-plus" />
        </Link>
      </div>

      <TenantsTable rows={tableRows} />
    </div>
  );
}
