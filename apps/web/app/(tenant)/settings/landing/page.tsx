import { db, tenantLanding, services, products } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
import { getTenantMoney } from "@/lib/tenant-money";
import { PageContainer, PageHeader, PageMain } from "@/components/prime/form-layout";
import { LandingConfigForm } from "./landing-config-form";
import { ServiceCatalogManager } from "./service-catalog-manager";
import { ProductFeatureManager } from "./product-feature-manager";

export const dynamic = "force-dynamic";

export default async function LandingSettingsPage() {
  const ctx = await requireFeature("landing");
  const { money } = await getTenantMoney(ctx.tenantId);

  const [config, serviceRows, productRows] = await Promise.all([
    db.query.tenantLanding.findFirst({
      where: eq(tenantLanding.tenantId, ctx.tenantId),
    }),
    db.query.services.findMany({
      where: and(eq(services.tenantId, ctx.tenantId), isNull(services.deletedAt)),
      orderBy: (s, { asc }) => [asc(s.landingSortOrder), asc(s.name)],
      columns: {
        id: true,
        name: true,
        isActive: true,
        priceCents: true,
        durationMinutes: true,
        description: true,
        publishedOnLanding: true,
        landingImageUrl: true,
        landingSortOrder: true,
      },
    }),
    db.query.products.findMany({
      where: and(eq(products.tenantId, ctx.tenantId), isNull(products.deletedAt)),
      orderBy: (p, { asc }) => [asc(p.name)],
      columns: {
        id: true,
        name: true,
        active: true,
        priceCents: true,
        featuredOnLanding: true,
        landingImageUrl: true,
      },
    }),
  ]);

  const publicUrl = `https://landing.tu-dominio.com/?slug=${ctx.tenantSlug}`;

  const serviceItems = serviceRows.map((s) => ({
    id: s.id,
    name: s.name,
    isActive: s.isActive,
    priceLabel: money(s.priceCents),
    durationMinutes: s.durationMinutes,
    description: s.description,
    publishedOnLanding: s.publishedOnLanding,
    landingImageUrl: s.landingImageUrl,
    landingSortOrder: s.landingSortOrder,
  }));

  const productItems = productRows.map((p) => ({
    id: p.id,
    name: p.name,
    active: p.active,
    priceLabel: money(p.priceCents),
    featuredOnLanding: p.featuredOnLanding,
    landingImageUrl: p.landingImageUrl,
  }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader
          title="Landing / Catálogo público"
          subtitle="Tu mini-sitio web. Publica servicios, destaca productos y conecta tu WhatsApp. Los cambios se reflejan en la landing casi al instante."
        />

        <div className="grid! gap-6">
          {/* URL pública */}
          <div className="rounded-2xl border border-border/70 bg-muted/30 px-5 py-4">
            <p className="m-0 text-xs font-semibold uppercase tracking-wide text-color-secondary">
              Enlace público
            </p>
            <p className="m-0 mt-1 break-all font-mono text-sm text-900">{publicUrl}</p>
            <p className="m-0 mt-2 text-xs text-color-secondary">
              Comparte este enlace en tu bio de Instagram, Google o tarjetas. El{" "}
              <code className="rounded bg-muted px-1">slug</code> de tu negocio es{" "}
              <strong>{ctx.tenantSlug}</strong>.
            </p>
          </div>

          <LandingConfigForm config={config ?? null} />

          <ServiceCatalogManager items={serviceItems} />

          <ProductFeatureManager items={productItems} />
        </div>
      </PageContainer>
    </PageMain>
  );
}
