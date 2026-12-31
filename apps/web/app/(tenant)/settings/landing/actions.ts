"use server";

import { revalidatePath } from "next/cache";
import { db, tenantLanding, services, products } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { actionHasFeature } from "@/lib/require-feature";
import { isR2PublicConfigured, uploadPublicToR2 } from "@/lib/storage-r2";
import { detectImageType, imageContentType, imageExtension } from "@/lib/image-sniff";

type Result = { success: true } | { error: string };

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Sube una imagen de la landing al storage público (R2) y devuelve su URL
 * estable. El dueño sube el archivo una sola vez; el sistema guarda la URL.
 */
export async function uploadLandingImage(
  formData: FormData,
): Promise<{ url: string } | { error: string }> {
  if (!(await actionHasFeature("landing"))) return { error: "Tu plan no incluye la landing." };
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  if (!isR2PublicConfigured()) {
    return { error: "El almacenamiento de imágenes aún no está configurado (R2_PUBLIC_BUCKET/R2_PUBLIC_BASE)." };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "No se recibió ninguna imagen." };
  if (file.size > MAX_IMAGE_BYTES) return { error: "La imagen supera el máximo de 5 MB." };

  const body = Buffer.from(await file.arrayBuffer());
  const detected = detectImageType(body);
  if (!detected) return { error: "Formato no soportado. Usa PNG, JPG o WebP." };

  const key = `landing/${member.tenantId}/${crypto.randomUUID()}.${imageExtension(detected)}`;

  try {
    const { url } = await uploadPublicToR2({ key, body, contentType: imageContentType(detected) });
    return { url };
  } catch (err) {
    console.error("[landing] upload image failed:", err);
    return { error: "No se pudo subir la imagen. Intenta de nuevo." };
  }
}

/** Limpia un string opcional → null si vacío, recorta a `max`. */
function clean(value: FormDataEntryValue | null, max: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  if (!t) return null;
  return t.slice(0, max);
}

/** Valida una URL http(s); null si no aplica. */
function cleanUrl(value: FormDataEntryValue | null): string | null {
  const t = clean(value, 2048);
  if (!t) return null;
  try {
    const u = new URL(t);
    return u.protocol === "http:" || u.protocol === "https:" ? t : null;
  } catch {
    return null;
  }
}

/** Guarda la configuración general de la landing (misión, visión, hero, contacto). */
export async function saveLandingConfig(formData: FormData): Promise<Result> {
  if (!(await actionHasFeature("landing"))) return { error: "Tu plan no incluye la landing." };
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const phoneRaw = clean(formData.get("whatsappNumber"), 20);
  const whatsappNumber = phoneRaw ? phoneRaw.replace(/[^0-9]/g, "") || null : null;
  if (whatsappNumber && (whatsappNumber.length < 7 || whatsappNumber.length > 15)) {
    return { error: "El número de WhatsApp debe tener entre 7 y 15 dígitos (formato internacional, ej: 573001234567)." };
  }

  const email = clean(formData.get("contactEmail"), 255);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "El correo de contacto no es válido." };
  }

  const values = {
    tenantId: ctx.tenantId,
    enabled: formData.get("enabled") === "true",
    heroTitle: clean(formData.get("heroTitle"), 120),
    heroTitleEn: clean(formData.get("heroTitleEn"), 120),
    heroSubtitle: clean(formData.get("heroSubtitle"), 240),
    heroSubtitleEn: clean(formData.get("heroSubtitleEn"), 240),
    heroImageUrl: cleanUrl(formData.get("heroImageUrl")),
    mission: clean(formData.get("mission"), 2000),
    missionEn: clean(formData.get("missionEn"), 2000),
    vision: clean(formData.get("vision"), 2000),
    visionEn: clean(formData.get("visionEn"), 2000),
    whatsappNumber,
    whatsappMessage: clean(formData.get("whatsappMessage"), 280),
    whatsappMessageEn: clean(formData.get("whatsappMessageEn"), 280),
    contactEmail: email,
    address: clean(formData.get("address"), 255),
    instagramUrl: cleanUrl(formData.get("instagramUrl")),
    facebookUrl: cleanUrl(formData.get("facebookUrl")),
    tiktokUrl: cleanUrl(formData.get("tiktokUrl")),
    updatedAt: new Date(),
  };

  await db
    .insert(tenantLanding)
    .values(values)
    .onConflictDoUpdate({ target: tenantLanding.tenantId, set: values });

  revalidatePath("/settings/landing");
  return { success: true };
}

/** Publica/oculta un servicio en la landing + imagen y orden. Verifica dueño. */
export async function updateServiceLanding(
  serviceId: string,
  data: { published: boolean; imageUrl?: string | null; sortOrder?: number },
): Promise<Result> {
  if (!(await actionHasFeature("landing"))) return { error: "Tu plan no incluye la landing." };
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const owned = await db.query.services.findFirst({
    where: and(eq(services.id, serviceId), eq(services.tenantId, ctx.tenantId)),
    columns: { id: true },
  });
  if (!owned) return { error: "Servicio no encontrado" };

  const imageUrl =
    data.imageUrl === undefined
      ? undefined
      : cleanUrl(data.imageUrl ?? "");
  const sortOrder =
    data.sortOrder === undefined
      ? undefined
      : Math.max(0, Math.min(9999, Math.trunc(Number(data.sortOrder) || 0)));

  await db
    .update(services)
    .set({
      publishedOnLanding: data.published,
      ...(imageUrl !== undefined ? { landingImageUrl: imageUrl } : {}),
      ...(sortOrder !== undefined ? { landingSortOrder: sortOrder } : {}),
    })
    .where(and(eq(services.id, serviceId), eq(services.tenantId, ctx.tenantId)));

  revalidatePath("/settings/landing");
  return { success: true };
}

/** Destaca/quita un producto del slider de la landing + imagen. Verifica dueño. */
export async function updateProductLanding(
  productId: string,
  data: { featured: boolean; imageUrl?: string | null },
): Promise<Result> {
  if (!(await actionHasFeature("landing"))) return { error: "Tu plan no incluye la landing." };
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const owned = await db.query.products.findFirst({
    where: and(eq(products.id, productId), eq(products.tenantId, ctx.tenantId)),
    columns: { id: true },
  });
  if (!owned) return { error: "Producto no encontrado" };

  const imageUrl =
    data.imageUrl === undefined ? undefined : cleanUrl(data.imageUrl ?? "");

  await db
    .update(products)
    .set({
      featuredOnLanding: data.featured,
      ...(imageUrl !== undefined ? { landingImageUrl: imageUrl } : {}),
    })
    .where(and(eq(products.id, productId), eq(products.tenantId, ctx.tenantId)));

  revalidatePath("/settings/landing");
  return { success: true };
}
