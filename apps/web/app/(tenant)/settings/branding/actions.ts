"use server";

import { revalidatePath } from "next/cache";
import { db, tenantBranding } from "@vitalsync/db";
import { requireActiveMembership } from "@/lib/require-membership";
import { getTenantSubscription } from "@/lib/subscription";
import { hasFeature } from "@/lib/entitlements";
import { detectImageType, imageContentType } from "@/lib/image-sniff";

// Color válido en CSS: hex (#RGB / #RRGGBB) o HSL numérico ("H S% L%").
const CSS_COLOR_RE =
  /^(?:#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})|\d{1,3}(?:\.\d+)?\s+\d{1,3}(?:\.\d+)?%\s+\d{1,3}(?:\.\d+)?%)$/;
const FONT_FAMILY_RE = /^[a-zA-Z0-9 ,'-]{1,80}$/;
const RADIUS_REM_RE = /^\d{1,2}(?:\.\d{1,2})?$/;
const FORBIDDEN_CSS_RE = /<|<\/style|@import|url\s*\(|expression\s*\(|javascript\s*:/i;

function isValidCssColor(value: string): boolean {
  return value.length <= 20 && CSS_COLOR_RE.test(value);
}

function isAllowedLogoUrl(raw: string): boolean {
  // Los logos se guardan como data URL en la BD (ver más abajo): aceptar solo
  // imágenes; HTML u otros tipos en data: se rechazan.
  // svg+xml solo para logos YA guardados (antes se permitían); en <img> un SVG
  // no ejecuta scripts. Las subidas nuevas siguen limitadas a PNG/JPEG/WEBP.
  if (/^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(raw)) return true;
  const publicBase = process.env.R2_PUBLIC_BASE?.trim();
  if (!publicBase) return false;
  try {
    const url = new URL(raw);
    const base = new URL(publicBase);
    return url.protocol === "https:" && url.host === base.host;
  } catch {
    return false;
  }
}

export async function saveBranding(
  formData: FormData,
): Promise<{ error: string } | void> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  // Personalización de marca/diseño es un beneficio Plus+.
  const sub = await getTenantSubscription(ctx.tenantId);
  if (!hasFeature(sub?.plan, "branding")) {
    return { error: "Tu plan no incluye personalización de marca. Mejora tu plan." };
  }

  const appName = (formData.get("appName") as string | null) || null;
  const primaryHsl = ((formData.get("primaryHsl") as string | null) ?? "").trim() || "220 90% 56%";
  const secondaryHsl = ((formData.get("secondaryHsl") as string | null) ?? "").trim() || "0 0% 96.1%";
  const accentHsl = ((formData.get("accentHsl") as string | null) ?? "").trim() || null;
  const backgroundHsl = ((formData.get("backgroundHsl") as string | null) ?? "").trim() || null;
  const fontFamily = ((formData.get("fontFamily") as string | null) ?? "").trim() || null;
  const radiusRem = ((formData.get("radiusRem") as string | null) ?? "").trim() || "0.50";

  if (!isValidCssColor(primaryHsl)) return { error: "Color primario inválido." };
  if (!isValidCssColor(secondaryHsl)) return { error: "Color secundario inválido." };
  if (accentHsl && !isValidCssColor(accentHsl)) return { error: "Color de acento inválido." };
  if (backgroundHsl && !isValidCssColor(backgroundHsl)) return { error: "Color de fondo inválido." };
  if (fontFamily && !FONT_FAMILY_RE.test(fontFamily)) return { error: "Fuente tipográfica inválida." };
  if (!RADIUS_REM_RE.test(radiusRem)) return { error: "Radio de borde inválido." };

  const hasCustomCss = formData.has("customCss");
  let customCss: string | null | undefined;
  if (hasCustomCss) {
    const rawCss = formData.get("customCss");
    if (typeof rawCss !== "string") return { error: "CSS personalizado inválido." };
    customCss = rawCss.trim() || null;
    if (customCss && FORBIDDEN_CSS_RE.test(customCss)) {
      return { error: "El CSS personalizado contiene construcciones no permitidas." };
    }
  }

  const currentLogoRaw = ((formData.get("currentLogoUrl") as string | null) ?? "").trim();
  const explicitLogoRaw = ((formData.get("logoUrl") as string | null) ?? "").trim();
  for (const candidate of [currentLogoRaw, explicitLogoRaw]) {
    if (candidate && !isAllowedLogoUrl(candidate)) {
      return { error: "La URL del logo debe usar HTTPS en el host público configurado." };
    }
  }

  // Logo: se valida contenido real (solo PNG/JPEG/WEBP; SVG/HTML rechazados).
  let logoUrl: string | null = currentLogoRaw || explicitLogoRaw || null;
  const logoFile = formData.get("logo");
  if (logoFile instanceof File && logoFile.size > 0) {
    if (logoFile.size > 150 * 1024)
      return { error: "El logo no debe superar 150KB. Usa un PNG, JPG o WEBP optimizado." };
    const buffer = Buffer.from(await logoFile.arrayBuffer());
    const detected = detectImageType(buffer);
    if (!detected) {
      return { error: "Formato de logo no soportado. Usa PNG, JPG o WEBP válido." };
    }
    logoUrl = `data:${imageContentType(detected)};base64,${buffer.toString("base64")}`;
  }

  await db
    .insert(tenantBranding)
    .values({
      tenantId: ctx.tenantId,
      appName,
      logoUrl,
      primaryHsl,
      secondaryHsl,
      accentHsl,
      backgroundHsl,
      fontFamily,
      radiusRem,
      ...(hasCustomCss ? { customCss } : {}),
    })
    .onConflictDoUpdate({
      target: tenantBranding.tenantId,
      set: {
        appName,
        logoUrl,
        primaryHsl,
        secondaryHsl,
        accentHsl,
        backgroundHsl,
        fontFamily,
        radiusRem,
        ...(hasCustomCss ? { customCss } : {}),
        updatedAt: new Date(),
      },
    });

  revalidatePath("/settings/branding");
  revalidatePath("/", "layout");
}
