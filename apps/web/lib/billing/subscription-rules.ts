import crypto from "node:crypto";

/**
 * Reglas puras de la suscripción SaaS (Mercado Pago preapproval).
 * Sin DB ni Next: así se prueban con vitest.
 */

export const VALID_PLANS = ["starter", "plus", "extra"] as const;
export type PlanId = (typeof VALID_PLANS)[number];

export function isValidPlan(plan: unknown): plan is PlanId {
  return typeof plan === "string" && (VALID_PLANS as readonly string[]).includes(plan);
}

/** Días de gracia tras `currentPeriodEnd` mientras MP reintenta el cobro. */
export const PAYMENT_GRACE_DAYS = 3;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** external_reference = "tenantId:plan" (lo fija nuestro servidor al crear la preapproval). */
export function parseExternalRef(ref: string | null | undefined): { tenantId: string; plan: PlanId } | null {
  if (!ref) return null;
  const parts = ref.split(":");
  if (parts.length !== 2) return null;
  const [tenantId, plan] = parts as [string, string];
  if (!UUID_RE.test(tenantId) || !isValidPlan(plan)) return null;
  return { tenantId, plan };
}

/**
 * Manifest oficial de Mercado Pago para `x-signature`:
 *   id:<data.id>;request-id:<x-request-id>;ts:<ts>;
 * - Lleva `;` final.
 * - data.id alfanumérico va en minúsculas.
 * - Si falta un valor, su par se omite.
 */
export function buildMpManifest(dataId: string, requestId: string, ts: string): string {
  let manifest = "";
  if (dataId) manifest += `id:${dataId.toLowerCase()};`;
  if (requestId) manifest += `request-id:${requestId};`;
  if (ts) manifest += `ts:${ts};`;
  return manifest;
}

export function parseXSignature(xSignature: string): { ts?: string; v1?: string } {
  const out: Record<string, string> = {};
  for (const part of xSignature.split(",")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return { ts: out.ts, v1: out.v1 };
}

export function verifyMpSignature(params: {
  dataId: string;
  requestId: string;
  xSignature: string;
  secret: string;
}): boolean {
  const { ts, v1 } = parseXSignature(params.xSignature);
  if (!ts || !v1) return false;
  const manifest = buildMpManifest(params.dataId, params.requestId, ts);
  const expected = crypto.createHmac("sha256", params.secret).update(manifest).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(v1);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** "YYYY-MM-DD" → +1 mes en UTC, recortando a fin de mes (31 ene → 28/29 feb). */
export function addOneMonth(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number) as [number, number, number];
  const lastDayNext = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); // m es 1-based → mes siguiente
  const day = Math.min(d, lastDayNext);
  return new Date(Date.UTC(y, m, day)).toISOString().slice(0, 10);
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function maxIsoDate(a: string | null | undefined, b: string): string {
  if (!a) return b;
  return a > b ? a : b;
}

export type SubscriptionLike = {
  status: string;
  trialEndsAt: Date | null;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  mpPreapprovalId: string | null;
};

/**
 * ¿El tenant tiene acceso a la app?
 * - trialing: hasta `trialEndsAt`.
 * - active pagado por MP (o con cancelación programada): hasta
 *   `currentPeriodEnd` + días de gracia (MP reintenta cobros fallidos).
 * - active sin MP y sin cancelación (cortesía/manual del superadmin):
 *   sin vencimiento automático, como hasta ahora.
 * - cancelled / paused / otro: sin acceso.
 */
export function hasActiveAccess(sub: SubscriptionLike | null, now: Date = new Date()): boolean {
  if (!sub) return false;
  if (sub.status === "trialing") {
    return !!sub.trialEndsAt && sub.trialEndsAt.getTime() > now.getTime();
  }
  if (sub.status === "active") {
    if (!sub.mpPreapprovalId && !sub.cancelAtPeriodEnd) return true;
    return todayIso(now) <= addDays(sub.currentPeriodEnd, PAYMENT_GRACE_DAYS);
  }
  return false;
}
