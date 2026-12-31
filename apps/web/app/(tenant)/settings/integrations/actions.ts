"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, tenantGoogleSettings } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { signOAuthState } from "@/lib/oauth-state";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";

/** Scope mínimo: solo archivos creados por VitalSync. */
const SCOPES = [
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/userinfo.email",
].join(" ");

function callbackUrl(): string {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "https://vitalsyncapp.cloud";
  return `${base.replace(/\/$/, "")}/api/google/oauth/callback`;
}

/**
 * Inicia el flujo OAuth de Google Drive para conectar la cuenta del tenant.
 * Requiere GOOGLE_CLIENT_ID configurado en el servidor.
 */
export async function startGoogleConnect(): Promise<{ error: string } | void> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return {
      error:
        "La integración con Google Drive aún no está habilitada. Falta configurar GOOGLE_CLIENT_ID.",
    };
  }

  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", callbackUrl());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", SCOPES);
  url.searchParams.set("access_type", "offline"); // refresh_token
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", signOAuthState({ kind: "gdrive", tenantId: member.tenantId, userId: member.userId }));

  redirect(url.toString());
}

/** Desconecta el Drive del tenant (no borra archivos en Drive, solo el token). */
export async function disconnectGoogle() {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  await db
    .update(tenantGoogleSettings)
    .set({
      accessToken: null,
      refreshToken: null,
      expiresAt: null,
      googleEmail: null,
      rootFolderId: null,
      connectedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(tenantGoogleSettings.tenantId, member.tenantId));

  revalidatePath("/settings/integrations");
  return { success: true };
}
