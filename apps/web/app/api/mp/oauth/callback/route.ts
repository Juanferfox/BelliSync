import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { db, tenants, tenantPaymentSettings } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { encryptSecret } from "@/lib/crypto";
import { verifyOAuthState } from "@/lib/oauth-state";
import { callbackUserIsTenantAdmin } from "@/lib/oauth-callback-auth";

const MP_TOKEN_URL = "https://api.mercadopago.com/oauth/token";

/**
 * Callback OAuth de Mercado Pago (Marketplace). MP redirige aquí con ?code y
 * ?state=<state firmado, ver lib/oauth-state>. Intercambiamos el code por el access_token del NEGOCIO y lo
 * guardamos cifrado. Luego volvemos al subdominio del tenant.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "https://vitalsyncapp.cloud";

  // state firmado (tenant + usuario + caducidad) y sesión del mismo admin.
  const st = verifyOAuthState(url.searchParams.get("state"), "mp");
  if (!code || !st || !(await callbackUserIsTenantAdmin(st.userId, st.tenantId))) {
    return NextResponse.redirect(`${base}/settings/payments?mp=error`);
  }
  const tenantId = st.tenantId;

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    columns: { slug: true },
  });
  if (!tenant) {
    return NextResponse.redirect(`${base}/settings/payments?mp=error`);
  }

  // Destino final: el subdominio del tenant.
  const proto = base.startsWith("https") ? "https" : "http";
  const host = base.replace(/^https?:\/\//, "");
  const tenantUrl = `${proto}://${tenant.slug}.${host}/settings/payments`;

  const clientId = process.env.MP_CLIENT_ID;
  const clientSecret = process.env.MP_CLIENT_SECRET;
  const redirectUri = `${base.replace(/\/$/, "")}/api/mp/oauth/callback`;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${tenantUrl}?mp=error`);
  }

  try {
    const res = await fetch(MP_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
      }),
    });
    const data = (await res.json()) as {
      access_token?: string;
      refresh_token?: string;
      user_id?: number | string;
      public_key?: string;
    };
    if (!res.ok || !data.access_token || !data.user_id) {
      return NextResponse.redirect(`${tenantUrl}?mp=error`);
    }

    await db
      .insert(tenantPaymentSettings)
      .values({
        tenantId,
        onlinePaymentsEnabled: true,
        mpUserId: String(data.user_id),
        mpAccessToken: encryptSecret(data.access_token),
        mpRefreshToken: data.refresh_token ? encryptSecret(data.refresh_token) : null,
        mpPublicKey: data.public_key ?? null,
        mpConnectedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: tenantPaymentSettings.tenantId,
        set: {
          onlinePaymentsEnabled: true,
          mpUserId: String(data.user_id),
          mpAccessToken: encryptSecret(data.access_token),
          mpRefreshToken: data.refresh_token ? encryptSecret(data.refresh_token) : null,
          mpPublicKey: data.public_key ?? null,
          mpConnectedAt: new Date(),
          updatedAt: new Date(),
        },
      });

    return NextResponse.redirect(`${tenantUrl}?mp=connected`);
  } catch {
    return NextResponse.redirect(`${tenantUrl}?mp=error`);
  }
}
