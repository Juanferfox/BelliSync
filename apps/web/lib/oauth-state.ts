import crypto from "node:crypto";

/**
 * `state` firmado para los flujos OAuth (Mercado Pago, Google Drive y Google
 * Calendar). Antes el state era el tenantId en claro (público: sale en las
 * URLs de reserva), así que cualquiera podía completar un OAuth con SU cuenta
 * y dejarla vinculada al tenant de otro. Ahora el state lleva tenant, usuario,
 * tipo y caducidad, firmado con HMAC: no se puede fabricar ni reutilizar tarde.
 */

export type OAuthKind = "mp" | "gdrive" | "gcal";

export type OAuthStatePayload = {
  kind: OAuthKind;
  tenantId: string;
  userId: string;
  staffId?: string;
  /** epoch ms */
  exp: number;
};

const TTL_MS: Record<OAuthKind, number> = {
  mp: 15 * 60_000,
  gdrive: 15 * 60_000,
  // El profesional puede completar la conexión en su propio dispositivo.
  gcal: 60 * 60_000,
};

function secret(): string {
  const s = process.env.OAUTH_STATE_SECRET ?? process.env.BETTER_AUTH_SECRET;
  if (!s) throw new Error("Falta OAUTH_STATE_SECRET/BETTER_AUTH_SECRET");
  return s;
}

function sign(data: string): string {
  return crypto.createHmac("sha256", secret()).update(data).digest("base64url");
}

export function signOAuthState(input: Omit<OAuthStatePayload, "exp">, now = Date.now()): string {
  const payload: OAuthStatePayload = { ...input, exp: now + TTL_MS[input.kind] };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${sign(data)}`;
}

export function verifyOAuthState(
  state: string | null | undefined,
  kind: OAuthKind,
  now = Date.now(),
): OAuthStatePayload | null {
  if (!state) return null;
  const dot = state.lastIndexOf(".");
  if (dot <= 0) return null;
  const data = state.slice(0, dot);
  const sig = state.slice(dot + 1);
  const expected = sign(data);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let payload: OAuthStatePayload;
  try {
    payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as OAuthStatePayload;
  } catch {
    return null;
  }
  if (payload.kind !== kind || !payload.tenantId || !payload.userId) return null;
  if (typeof payload.exp !== "number" || payload.exp < now) return null;
  return payload;
}
