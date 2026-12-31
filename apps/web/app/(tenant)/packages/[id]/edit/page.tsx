import { notFound } from "next/navigation";
import { db, services, products, servicePackages } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import {
  PageMain,
  PageHeader,
  PageContainer,
} from "@/components/prime/form-layout";
import { PackageForm, type PackageFormItem } from "../../package-form";

export default async function EditPackagePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireTenantAccess();
  if (!ctx) return null;

  const [pkg, svcList, prodList] = await Promise.all([
    db.query.servicePackages.findFirst({
      where: and(
        eq(servicePackages.id, id),
        eq(servicePackages.tenantId, ctx.tenantId),
        isNull(servicePackages.deletedAt)
      ),
      with: { items: { with: { service: true, product: true } } },
    }),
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

  if (!pkg) notFound();

  const formItems: PackageFormItem[] = pkg.items.map((it) => ({
    type: it.serviceId ? "service" : "product",
    serviceId: it.serviceId ?? undefined,
    productId: it.productId ?? undefined,
    sessions: it.sessions,
  }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title="Editar paquete" subtitle={pkg.name} />
        <div className="mt-6">
          <PackageForm
            services={svcList}
            products={prodList}
            defaultValues={{
              id: pkg.id,
              name: pkg.name,
              description: pkg.description ?? undefined,
              priceCents: pkg.priceCents,
              originalPriceCents: pkg.originalPriceCents ?? undefined,
              isPromotion: pkg.isPromotion,
              promoLabel: pkg.promoLabel ?? undefined,
              promoStart: pkg.promoStart ?? undefined,
              promoEnd: pkg.promoEnd ?? undefined,
              isActive: pkg.isActive,
              items: formItems,
            }}
          />
        </div>
      </PageContainer>
    </PageMain>
  );
}
