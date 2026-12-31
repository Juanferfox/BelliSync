import "server-only";
import {
  db,
  tenants,
  tenantBranding,
  tenantLanding,
  services,
  products,
  serviceCategories,
} from "@vitalsync/db";
import { and, eq, isNull, asc, inArray } from "drizzle-orm";
import { getTenantCurrency, formatMoney, type CurrencyCode } from "@/lib/money";
import { getTenantSubscription, hasActiveAccess } from "@/lib/subscription";
import { hasFeature } from "@/lib/entitlements";

/**
 * Capa de datos PÚBLICOS de la landing.
 *
 * ⚠️ SEGURIDAD: este módulo es la única superficie que alimenta la landing
 * pública. Selecciona EXPLÍCITAMENTE solo columnas no sensibles. Nunca debe
 * exponer: costos (costCents), comisiones, stock, clientes, ids de staff,
 * finanzas ni configuración interna. Si agregas un campo, pregúntate si un
 * extraño podría verlo sin problema.
 */

export interface Localized {
  es: string | null;
  en: string | null;
}

export interface LandingPayload {
  tenant: { name: string; slug: string };
  currency: CurrencyCode;
  branding: {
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
  };
  config: {
    heroTitle: Localized;
    heroSubtitle: Localized;
    heroImageUrl: string | null;
    mission: Localized;
    vision: Localized;
    whatsappNumber: string | null;
    whatsappMessage: Localized;
    contactEmail: string | null;
    address: string | null;
    instagramUrl: string | null;
    facebookUrl: string | null;
    tiktokUrl: string | null;
  };
  categories: { id: string; name: string }[];
  services: {
    id: string;
    name: string;
    description: string | null;
    durationMinutes: number;
    priceMinor: number;
    priceLabel: string;
    categoryId: string | null;
    imageUrl: string | null;
  }[];
  products: {
    id: string;
    name: string;
    description: string | null;
    priceMinor: number;
    priceLabel: string;
    imageUrl: string | null;
  }[];
}

/** Deja solo dígitos: protege el link wa.me de inyección/espacios. */
function digitsOnly(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = value.replace(/[^0-9]/g, "");
  return d.length >= 7 && d.length <= 15 ? d : null;
}

/**
 * Devuelve el payload público de la landing de un negocio por su `slug`, o
 * `null` si el negocio no existe o no tiene la landing habilitada (en cuyo
 * caso el endpoint responde 404 — no se filtra que el tenant exista).
 */
export async function getLandingPayload(
  slug: string,
): Promise<LandingPayload | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!/^[a-z0-9-]{1,63}$/.test(cleanSlug)) return null;

  const tenant = await db.query.tenants.findFirst({
    where: and(eq(tenants.slug, cleanSlug), isNull(tenants.deletedAt)),
    columns: { id: true, name: true, slug: true, settings: true },
  });
  if (!tenant) return null;

  const landing = await db.query.tenantLanding.findFirst({
    where: eq(tenantLanding.tenantId, tenant.id),
  });
  // La landing solo responde si el dueño la publicó explícitamente.
  if (!landing || !landing.enabled) return null;

  // Gating por plan: la landing es feature del plan Scale (extra). Si el tenant
  // no la incluye o su suscripción no está activa, responde como no publicada
  // (404) — protege tanto la ruta integrada como la API pública standalone.
  const sub = await getTenantSubscription(tenant.id);
  if (!hasActiveAccess(sub) || !hasFeature(sub?.plan, "landing")) return null;

  const currency = getTenantCurrency(
    tenant.settings as Record<string, unknown> | null,
  );
  const fmt = (minor: number) => formatMoney(minor, currency);

  const [branding, serviceRows, productRows] = await Promise.all([
    db.query.tenantBranding.findFirst({
      where: eq(tenantBranding.tenantId, tenant.id),
    }),
    db
      .select({
        id: services.id,
        name: services.name,
        description: services.description,
        durationMinutes: services.durationMinutes,
        priceCents: services.priceCents,
        categoryId: services.categoryId,
        landingImageUrl: services.landingImageUrl,
        landingSortOrder: services.landingSortOrder,
      })
      .from(services)
      .where(
        and(
          eq(services.tenantId, tenant.id),
          eq(services.publishedOnLanding, true),
          eq(services.isActive, true),
          isNull(services.deletedAt),
        ),
      )
      .orderBy(asc(services.landingSortOrder), asc(services.name)),
    db
      .select({
        id: products.id,
        name: products.name,
        description: products.description,
        priceCents: products.priceCents,
        landingImageUrl: products.landingImageUrl,
      })
      .from(products)
      .where(
        and(
          eq(products.tenantId, tenant.id),
          eq(products.featuredOnLanding, true),
          eq(products.active, true),
          isNull(products.deletedAt),
        ),
      )
      .orderBy(asc(products.name)),
  ]);

  // Solo las categorías efectivamente usadas por servicios publicados.
  const categoryIds = [
    ...new Set(
      serviceRows.map((s) => s.categoryId).filter((id): id is string => !!id),
    ),
  ];
  const categoryRows = categoryIds.length
    ? await db
        .select({ id: serviceCategories.id, name: serviceCategories.name })
        .from(serviceCategories)
        .where(
          and(
            eq(serviceCategories.tenantId, tenant.id),
            inArray(serviceCategories.id, categoryIds),
          ),
        )
    : [];

  return {
    tenant: { name: tenant.name, slug: tenant.slug },
    currency,
    branding: {
      logoUrl: branding?.logoUrl ?? null,
      logoDarkUrl: branding?.logoDarkUrl ?? null,
      faviconUrl: branding?.faviconUrl ?? null,
      primaryHsl: branding?.primaryHsl ?? "220 90% 56%",
      secondaryHsl: branding?.secondaryHsl ?? "0 0% 96.1%",
      accentHsl: branding?.accentHsl ?? null,
      backgroundHsl: branding?.backgroundHsl ?? null,
      fontFamily: branding?.fontFamily ?? null,
      radiusRem: branding?.radiusRem ?? "0.50",
      appName: branding?.appName ?? null,
    },
    config: {
      heroTitle: { es: landing.heroTitle, en: landing.heroTitleEn },
      heroSubtitle: { es: landing.heroSubtitle, en: landing.heroSubtitleEn },
      heroImageUrl: landing.heroImageUrl,
      mission: { es: landing.mission, en: landing.missionEn },
      vision: { es: landing.vision, en: landing.visionEn },
      whatsappNumber: digitsOnly(landing.whatsappNumber),
      whatsappMessage: {
        es: landing.whatsappMessage,
        en: landing.whatsappMessageEn,
      },
      contactEmail: landing.contactEmail,
      address: landing.address,
      instagramUrl: landing.instagramUrl,
      facebookUrl: landing.facebookUrl,
      tiktokUrl: landing.tiktokUrl,
    },
    categories: categoryRows,
    services: serviceRows.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      durationMinutes: s.durationMinutes,
      priceMinor: s.priceCents,
      priceLabel: fmt(s.priceCents),
      categoryId: s.categoryId,
      imageUrl: s.landingImageUrl,
    })),
    products: productRows.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      priceMinor: p.priceCents,
      priceLabel: fmt(p.priceCents),
      imageUrl: p.landingImageUrl,
    })),
  };
}
