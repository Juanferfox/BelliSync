import Link from "next/link";
import { db, servicePackages, packageItems } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button } from "@/lib/primereact";
import {
  PageMain,
  PageHeader,
  PageContainer,
} from "@/components/prime/form-layout";
import { getTenantMoney } from "@/lib/tenant-money";
import { PackagesTable } from "./packages-table";

export default async function PackagesPage() {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const { money: formatCOP } = await getTenantMoney(ctx.tenantId);

  const [locale, pkgs] = await Promise.all([
    getLocale(),
    db.query.servicePackages.findMany({
      where: and(
        eq(servicePackages.tenantId, ctx.tenantId),
        isNull(servicePackages.deletedAt)
      ),
      with: { items: { with: { service: true, product: true } } },
      orderBy: (t, { desc }) => [desc(t.createdAt)],
    }),
  ]);
  const t = getT(locale);

  const rows = pkgs.map((pkg) => {
    const itemLabels = pkg.items
      .map((it) => {
        const name = it.service?.name ?? it.product?.name ?? "—";
        return `${name} x${it.sessions}`;
      })
      .join(", ");

    return {
      id: pkg.id,
      name: pkg.name,
      description: pkg.description ?? null,
      priceCents: pkg.priceCents,
      originalPriceCents: pkg.originalPriceCents ?? null,
      priceLabel: formatCOP(pkg.priceCents),
      isPromotion: pkg.isPromotion,
      promoLabel: pkg.promoLabel ?? null,
      promoStart: pkg.promoStart ?? null,
      promoEnd: pkg.promoEnd ?? null,
      isActive: pkg.isActive,
      itemCount: pkg.items.length,
      itemLabels,
      activeLabel: pkg.isActive ? t("common.active") : t("common.inactive"),
    };
  });

  return (
    <PageMain>
      <PageContainer>
        <PageHeader
          title={t("packages.title")}
          subtitle={t("packages.subtitle")}
        />

        <div className="mt-4 flex justify-end">
          <Link href="/packages/new">
            <Button label={t("packages.add")} icon="pi pi-plus" size="small" />
          </Link>
        </div>

        <div className="mt-4">
          <PackagesTable rows={rows} />
        </div>
      </PageContainer>
    </PageMain>
  );
}
