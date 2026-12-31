import { cache } from "react";
import { headers } from "next/headers";
import { db, tenants, tenantDomains } from "@vitalsync/db";
import { eq, and, isNotNull } from "drizzle-orm";

export type TenantContext = {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
};

export const getTenantContext = cache(async (): Promise<TenantContext | null> => {
  const h = await headers();
  const slug = h.get("x-tenant-slug");
  const host = h.get("x-tenant-host");

  if (slug) {
    const tenant = await db.query.tenants.findFirst({
      where: eq(tenants.slug, slug),
      columns: { id: true, slug: true, name: true },
    });
    if (tenant) return { tenantId: tenant.id, tenantSlug: tenant.slug, tenantName: tenant.name };
  }

  // Custom domain resolution
  if (host) {
    const domain = await db.query.tenantDomains.findFirst({
      where: and(
        eq(tenantDomains.host, host),
        isNotNull(tenantDomains.verifiedAt),
      ),
      columns: { tenantId: true },
    });
    if (domain) {
      const tenant = await db.query.tenants.findFirst({
        where: eq(tenants.id, domain.tenantId),
        columns: { id: true, slug: true, name: true },
      });
      if (tenant) return { tenantId: tenant.id, tenantSlug: tenant.slug, tenantName: tenant.name };
    }
  }

  return null;
});
