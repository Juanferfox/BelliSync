import { cache } from "react";
import { db, tenantBranding } from "@vitalsync/db";
import { eq } from "drizzle-orm";

export interface TenantBranding {
  logoUrl: string | null;
  logoDarkUrl: string | null;
  faviconUrl: string | null;
  primaryHsl: string;
  secondaryHsl: string;
  accentHsl: string | null;
  backgroundHsl: string | null;
  fontFamily: string | null;
  radiusRem: string;
  appName: string | null;
  customCss: string | null;
}

const defaults: TenantBranding = {
  logoUrl: null,
  logoDarkUrl: null,
  faviconUrl: null,
  primaryHsl: "220 90% 56%",
  secondaryHsl: "0 0% 96.1%",
  accentHsl: null,
  backgroundHsl: null,
  fontFamily: null,
  radiusRem: "0.50",
  appName: null,
  customCss: null,
};

export const getTenantBranding = cache(
  async (tenantId: string): Promise<TenantBranding> => {
    const row = await db.query.tenantBranding.findFirst({
      where: eq(tenantBranding.tenantId, tenantId),
    });

    if (!row) return defaults;

    return {
      logoUrl: row.logoUrl ?? null,
      logoDarkUrl: row.logoDarkUrl ?? null,
      faviconUrl: row.faviconUrl ?? null,
      primaryHsl: row.primaryHsl ?? defaults.primaryHsl,
      secondaryHsl: row.secondaryHsl ?? defaults.secondaryHsl,
      accentHsl: row.accentHsl ?? null,
      backgroundHsl: row.backgroundHsl ?? null,
      fontFamily: row.fontFamily ?? null,
      radiusRem: row.radiusRem ?? defaults.radiusRem,
      appName: row.appName ?? null,
      customCss: row.customCss ?? null,
    };
  },
);
