"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, tenantPaymentSettings } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { signOAuthState } from "@/lib/oauth-state";

const MP_AUTH_URL = "https://auth.mercadopago.com.co/authorization";

/** URL fija (apex) a donde MP devuelve el OAuth; el tenant viaja en `state`. */
function callbackUrl(): string {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "https://vitalsyncapp.cloud";
  return `${base.replace(/\/$/, "")}/api/mp/oauth/callback`;
}

/** Activa/desactiva los pagos online (sin desconectar la cuenta). */
export async function setOnlinePaymentsEnabled(enabled: boolean) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  await db
    .insert(tenantPaymentSettings)
    .values({ tenantId: member.tenantId, onlinePaymentsEnabled: enabled })
    .onConflictDoUpdate({
      target: tenantPaymentSettings.tenantId,
      set: { onlinePaymentsEnabled: enabled, updatedAt: new Date() },
    });

  revalidatePath("/settings/payments");
  return { success: true };
}

/**
 * Inicia el flujo OAuth (Marketplace) de Mercado Pago para conectar la cuenta
 * del negocio. Requiere MP_CLIENT_ID configurado.
 */
export async function startMpConnect(): Promise<{ error: string } | void> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  const clientId = process.env.MP_CLIENT_ID;
  if (!clientId) {
    return {
      error:
        "La conexión con Mercado Pago aún no está habilitada. Falta configurar la app de Mercado Pago (MP_CLIENT_ID).",
    };
  }

  // Aseguramos fila + dejamos pagos activados al iniciar la conexión.
  await db
    .insert(tenantPaymentSettings)
    .values({ tenantId: member.tenantId, onlinePaymentsEnabled: true })
    .onConflictDoUpdate({
      target: tenantPaymentSettings.tenantId,
      set: { onlinePaymentsEnabled: true, updatedAt: new Date() },
    });

  const url = new URL(MP_AUTH_URL);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("platform_id", "mp");
  url.searchParams.set("redirect_uri", callbackUrl());
  url.searchParams.set("state", signOAuthState({ kind: "mp", tenantId: member.tenantId, userId: member.userId }));

  redirect(url.toString());
}

/** Desconecta la cuenta de Mercado Pago del negocio. */
export async function disconnectMp() {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  await db
    .update(tenantPaymentSettings)
    .set({
      onlinePaymentsEnabled: false,
      mpUserId: null,
      mpAccessToken: null,
      mpRefreshToken: null,
      mpPublicKey: null,
      mpConnectedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(tenantPaymentSettings.tenantId, member.tenantId));

  revalidatePath("/settings/payments");
  return { success: true };
}
