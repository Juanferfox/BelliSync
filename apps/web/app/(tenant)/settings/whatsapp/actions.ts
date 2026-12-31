"use server";

import { revalidatePath } from "next/cache";
import { db, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { actionHasFeature } from "@/lib/require-feature";
import { readDepositConfig, type BotDepositConfig } from "@/lib/agent/deposit-config";
import { isR2PublicConfigured, tenantKey, uploadPublicToR2 } from "@/lib/storage-r2";
import { detectImageType, imageContentType, imageExtension } from "@/lib/image-sniff";

/**
 * Personaliza el nombre del asistente de WhatsApp (se guarda en
 * tenants.settings.botName). Default "VitalBot" si queda vacío.
 */
export async function updateBotName(
  formData: FormData,
): Promise<{ success: true } | { error: string }> {
  if (!(await actionHasFeature("whatsapp"))) {
    return { error: "Tu plan no incluye WhatsApp." };
  }
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const raw = ((formData.get("botName") as string | null) ?? "").trim();
  if (raw.length > 40) return { error: "El nombre no debe superar 40 caracteres." };
  // Solo letras, números, espacios y algunos signos para evitar inyección al prompt.
  if (raw && !/^[\p{L}\p{N} .,'_-]+$/u.test(raw)) {
    return { error: "Usa solo letras, números y espacios." };
  }

  const current = await db.query.tenants.findFirst({
    where: eq(tenants.id, ctx.tenantId),
    columns: { settings: true },
  });
  const settings = { ...(current?.settings ?? {}), botName: raw || undefined };

  await db
    .update(tenants)
    .set({ settings })
    .where(eq(tenants.id, ctx.tenantId));

  revalidatePath("/settings/whatsapp");
  return { success: true };
}

async function requireBotAdmin(): Promise<{ tenantId: string } | { error: string }> {
  if (!(await actionHasFeature("whatsapp"))) return { error: "Tu plan no incluye WhatsApp." };
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };
  return { tenantId: member.tenantId };
}

async function patchBotDeposit(tenantId: string, patch: Partial<BotDepositConfig>) {
  const current = await db.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    columns: { settings: true },
  });
  const settings = (current?.settings ?? {}) as Record<string, unknown>;
  const next = { ...readDepositConfig(settings), ...patch };
  await db.update(tenants).set({ settings: { ...settings, botDeposit: next } }).where(eq(tenants.id, tenantId));
  revalidatePath("/settings/whatsapp");
}

/** Guarda abono previo + datos de pago + números de aviso del chatbot. */
export async function updateDepositConfig(
  formData: FormData,
): Promise<{ success: true } | { error: string }> {
  const auth = await requireBotAdmin();
  if ("error" in auth) return auth;

  const enabled = formData.get("enabled") === "true";
  const amount = Math.round(Number(formData.get("amount") ?? 0));
  if (!Number.isFinite(amount) || amount < 0 || amount > 100_000_000) {
    return { error: "Monto de abono inválido." };
  }
  const accountNumber = String(formData.get("accountNumber") ?? "").trim();
  if (accountNumber && !/^[\d\- ]{5,30}$/.test(accountNumber)) {
    return { error: "El número de cuenta solo admite dígitos." };
  }
  const key = String(formData.get("key") ?? "").trim();
  if (key.length > 80) return { error: "La llave es demasiado larga." };
  const accountHolder = String(formData.get("accountHolder") ?? "").trim().slice(0, 80);
  const bankName = String(formData.get("bankName") ?? "").trim().slice(0, 60) || "Bancolombia";
  const typeRaw = String(formData.get("accountType") ?? "");
  const accountType = typeRaw === "ahorros" || typeRaw === "corriente" ? typeRaw : "";

  const phones = String(formData.get("notifyPhones") ?? "")
    .split(/[,\n;]/)
    .map((p) => p.replace(/\D/g, ""))
    .filter(Boolean);
  if (phones.length > 2) return { error: "Máximo 2 números de aviso." };
  if (phones.some((p) => p.length < 8 || p.length > 15)) {
    return { error: "Número de aviso inválido (8 a 15 dígitos, con indicativo)." };
  }

  const cfg = { ...readDepositConfig(null), amount, accountNumber, key, accountHolder, bankName, accountType } as BotDepositConfig;
  if (enabled) {
    const current = await db.query.tenants.findFirst({
      where: eq(tenants.id, auth.tenantId),
      columns: { settings: true },
    });
    const qrUrl = readDepositConfig(current?.settings as Record<string, unknown> | null).qrUrl;
    if (amount <= 0) return { error: "Define un monto de abono mayor a 0 para activarlo." };
    if (!accountNumber && !key && !qrUrl) {
      return { error: "Agrega al menos un medio de pago (cuenta, llave o QR)." };
    }
  }
  await patchBotDeposit(auth.tenantId, {
    enabled, amount, accountNumber, key, accountHolder, bankName,
    accountType: cfg.accountType, notifyPhones: phones,
  });
  return { success: true };
}

/** Sube la imagen del QR de pago (bucket público) y la guarda en la config. */
export async function uploadDepositQr(
  formData: FormData,
): Promise<{ success: true; url: string } | { error: string }> {
  const auth = await requireBotAdmin();
  if ("error" in auth) return auth;
  const file = formData.get("qr");
  if (!(file instanceof File) || file.size === 0) return { error: "Selecciona una imagen." };
  if (file.size > 3 * 1024 * 1024) return { error: "La imagen no debe superar 3 MB." };
  if (!isR2PublicConfigured()) return { error: "El almacenamiento de imágenes no está configurado." };

  const body = Buffer.from(await file.arrayBuffer());
  const detected = detectImageType(body);
  if (!detected) return { error: "Usa una imagen PNG, JPG o WEBP." };

  const { url } = await uploadPublicToR2({
    key: tenantKey(auth.tenantId, "bot", `deposit-qr-${Date.now()}.${imageExtension(detected)}`),
    body,
    contentType: imageContentType(detected),
  });
  await patchBotDeposit(auth.tenantId, { qrUrl: url });
  return { success: true, url };
}

export async function removeDepositQr(): Promise<{ success: true } | { error: string }> {
  const auth = await requireBotAdmin();
  if ("error" in auth) return auth;
  await patchBotDeposit(auth.tenantId, { qrUrl: "" });
  return { success: true };
}
