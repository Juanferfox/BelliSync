import { NextResponse } from "next/server";
import { verifyOAuthState } from "@/lib/oauth-state";
import { callbackUserIsTenantAdmin } from "@/lib/oauth-callback-auth";
import type { NextRequest } from "next/server";
import { db, tenants, tenantGoogleSettings, staff, staffGoogleSettings } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";
import { encryptSecret } from "@/lib/crypto";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";

/**
 * Callback OAuth de Google, compartido por dos flujos:
 * - Drive (tenant):     state = "<tenantId>"
 * - Calendar (staff):   state = "cal:<tenantId>:<staffId>"
 * Intercambia el code por access_token + refresh_token y los guarda cifrados.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const errorParam = url.searchParams.get("error");

  const base = process.env.NEXT_PUBLIC_APP_URL ?? "https://vitalsyncapp.cloud";

  // ── Flujo Calendar por profesional ────────────────────────────────────────
  // state firmado; el profesional puede completarlo en su propio dispositivo,
  // por eso aquí no se exige la sesión del admin que lo inició.
  const cal = verifyOAuthState(state, "gcal");
  if (cal) {
    return handleStaffCalendarCallback(code, cal.tenantId, cal.staffId ?? null, errorParam, base);
  }

  // ── Flujo Drive del tenant: state firmado + sesión del mismo admin ────────
  const drive = verifyOAuthState(state, "gdrive");
  if (errorParam || !code || !drive || !(await callbackUserIsTenantAdmin(drive.userId, drive.tenantId))) {
    return NextResponse.redirect(`${base}/settings/integrations?google=error`);
  }
  const tenantId = drive.tenantId;

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    columns: { slug: true },
  });
  if (!tenant) {
    return NextResponse.redirect(`${base}/settings/integrations?google=error`);
  }

  const proto = base.startsWith("https") ? "https" : "http";
  const host = base.replace(/^https?:\/\//, "");
  const tenantUrl = `${proto}://${tenant.slug}.${host}/settings/integrations`;

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = `${base.replace(/\/$/, "")}/api/google/oauth/callback`;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${tenantUrl}?google=error`);
  }

  try {
    // 1. Intercambiar code por tokens.
    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    const tokens = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!tokenRes.ok || !tokens.access_token) {
      return NextResponse.redirect(`${tenantUrl}?google=error`);
    }

    // 2. Obtener email de la cuenta conectada.
    const userInfoRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const userInfo = (await userInfoRes.json()) as { email?: string };

    const expiresAt = tokens.expires_in
      ? new Date(Date.now() + tokens.expires_in * 1000)
      : null;

    await db
      .insert(tenantGoogleSettings)
      .values({
        tenantId,
        googleEmail: userInfo.email ?? null,
        accessToken: encryptSecret(tokens.access_token),
        refreshToken: tokens.refresh_token ? encryptSecret(tokens.refresh_token) : null,
        expiresAt,
        connectedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: tenantGoogleSettings.tenantId,
        set: {
          googleEmail: userInfo.email ?? null,
          accessToken: encryptSecret(tokens.access_token),
          refreshToken: tokens.refresh_token ? encryptSecret(tokens.refresh_token) : null,
          expiresAt,
          connectedAt: new Date(),
          updatedAt: new Date(),
        },
      });

    return NextResponse.redirect(`${tenantUrl}?google=connected`);
  } catch {
    return NextResponse.redirect(`${tenantUrl}?google=error`);
  }
}

/**
 * Flujo Calendar: state firmado (kind "gcal") con tenantId y staffId. Guarda los tokens en
 * staff_google_settings y redirige a Ajustes → Staff del tenant.
 */
async function handleStaffCalendarCallback(
  code: string | null,
  tenantId: string,
  staffId: string | null,
  errorParam: string | null,
  base: string,
): Promise<NextResponse> {
  const fallback = `${base}/settings/staff?gcal=error`;

  if (errorParam || !code || !tenantId || !staffId) {
    return NextResponse.redirect(fallback);
  }

  const [tenant, staffRow] = await Promise.all([
    db.query.tenants.findFirst({
      where: eq(tenants.id, tenantId),
      columns: { slug: true },
    }),
    db.query.staff.findFirst({
      where: and(eq(staff.id, staffId), eq(staff.tenantId, tenantId)),
      columns: { id: true },
    }),
  ]);
  if (!tenant || !staffRow) return NextResponse.redirect(fallback);

  const proto = base.startsWith("https") ? "https" : "http";
  const host = base.replace(/^https?:\/\//, "");
  const staffUrl = `${proto}://${tenant.slug}.${host}/settings/staff`;

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = `${base.replace(/\/$/, "")}/api/google/oauth/callback`;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${staffUrl}?gcal=error`);
  }

  try {
    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    const tokens = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!tokenRes.ok || !tokens.access_token) {
      return NextResponse.redirect(`${staffUrl}?gcal=error`);
    }

    const userInfoRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const userInfo = (await userInfoRes.json()) as { email?: string };

    const expiresAt = tokens.expires_in
      ? new Date(Date.now() + tokens.expires_in * 1000)
      : null;

    await db
      .insert(staffGoogleSettings)
      .values({
        staffId,
        tenantId,
        googleEmail: userInfo.email ?? null,
        accessToken: encryptSecret(tokens.access_token),
        refreshToken: tokens.refresh_token
          ? encryptSecret(tokens.refresh_token)
          : null,
        expiresAt,
        syncEnabled: true,
        connectedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: staffGoogleSettings.staffId,
        set: {
          googleEmail: userInfo.email ?? null,
          accessToken: encryptSecret(tokens.access_token),
          refreshToken: tokens.refresh_token
            ? encryptSecret(tokens.refresh_token)
            : null,
          expiresAt,
          syncEnabled: true,
          connectedAt: new Date(),
          updatedAt: new Date(),
        },
      });

    return NextResponse.redirect(`${staffUrl}?gcal=connected`);
  } catch {
    return NextResponse.redirect(`${staffUrl}?gcal=error`);
  }
}
