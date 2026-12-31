import { db, services, products } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import {
  PageMain,
  PageHeader,
  PageContainer,
} from "@/components/prime/form-layout";
import { PackageForm } from "../package-form";

export default async function NewPackagePage() {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;

  const [svcList, prodList] = await Promise.all([
    db.query.services.findMany({
      where: and(eq(services.tenantId, ctx.tenantId), isNull(services.deletedAt), eq(services.isActive, true)),
      orderBy: (t, { asc }) => [asc(t.name)],
      columns: { id: true, name: true },
    }),
    db.query.products.findMany({
      where: and(eq(products.tenantId, ctx.tenantId), isNull(products.deletedAt), eq(products.active, true)),
      orderBy: (t, { asc }) => [asc(t.name)],
      columns: { id: true, name: true },
    }),
  ]);

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title="Nuevo paquete" subtitle="Crea un paquete de servicios o una promoción." />
        <div className="mt-6">
          <PackageForm services={svcList} products={prodList} />
        </div>
      </PageContainer>
    </PageMain>
  );
}
