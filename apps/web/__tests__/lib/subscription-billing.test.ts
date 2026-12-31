import crypto from "node:crypto";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  addOneMonth,
  buildMpManifest,
  hasActiveAccess,
  parseExternalRef,
  verifyMpSignature,
} from "@/lib/billing/subscription-rules";

const TENANT = "99263569-c171-4318-a657-b707cd46c2b1";

describe("firma x-signature de Mercado Pago", () => {
  it("usa el manifest oficial con ';' final e id en minúsculas", () => {
    expect(buildMpManifest("ABC123", "req-1", "1700")).toBe("id:abc123;request-id:req-1;ts:1700;");
  });

  it("omite request-id si no viene", () => {
    expect(buildMpManifest("123", "", "1700")).toBe("id:123;ts:1700;");
  });

  it("acepta una firma calculada como la calcula MP y rechaza una alterada", () => {
    const secret = "s3cr3t";
    const v1 = crypto.createHmac("sha256", secret).update("id:123;request-id:r;ts:99;").digest("hex");
    const xSignature = `ts=99,v1=${v1}`;
    expect(verifyMpSignature({ dataId: "123", requestId: "r", xSignature, secret })).toBe(true);
    expect(verifyMpSignature({ dataId: "124", requestId: "r", xSignature, secret })).toBe(false);
    expect(verifyMpSignature({ dataId: "123", requestId: "r", xSignature: "ts=99", secret })).toBe(false);
  });
});

describe("fechas de periodo", () => {
  it("suma un mes recortando a fin de mes", () => {
    expect(addOneMonth("2026-01-31")).toBe("2026-02-28");
    expect(addOneMonth("2028-01-31")).toBe("2028-02-29");
    expect(addOneMonth("2026-11-23")).toBe("2026-12-23");
    expect(addOneMonth("2026-12-15")).toBe("2027-01-15");
  });
});

describe("external_reference", () => {
  it("solo acepta tenantId uuid + plan válido", () => {
    expect(parseExternalRef(`${TENANT}:plus`)).toEqual({ tenantId: TENANT, plan: "plus" });
    expect(parseExternalRef(`${TENANT}:gold`)).toBeNull();
    expect(parseExternalRef("x:plus")).toBeNull();
    expect(parseExternalRef("")).toBeNull();
  });
});

describe("hasActiveAccess", () => {
  const now = new Date("2026-11-23T15:00:00Z");
  const base = { trialEndsAt: null, currentPeriodEnd: "2026-11-30", cancelAtPeriodEnd: false, mpPreapprovalId: null };

  it("trial vigente sí, vencido no", () => {
    expect(hasActiveAccess({ ...base, status: "trialing", trialEndsAt: new Date("2026-11-24T00:00:00Z") }, now)).toBe(true);
    expect(hasActiveAccess({ ...base, status: "trialing", trialEndsAt: new Date("2026-11-22T00:00:00Z") }, now)).toBe(false);
  });

  it("activo manual (cortesía, sin MP) no vence solo", () => {
    expect(hasActiveAccess({ ...base, status: "active", currentPeriodEnd: "2025-01-01" }, now)).toBe(true);
  });

  it("activo por MP: vigente + 3 días de gracia", () => {
    const mp = { ...base, status: "active", mpPreapprovalId: "pre_1" };
    expect(hasActiveAccess({ ...mp, currentPeriodEnd: "2026-11-20" }, now)).toBe(true); // día 3 de gracia
    expect(hasActiveAccess({ ...mp, currentPeriodEnd: "2026-11-19" }, now)).toBe(false);
  });

  it("cancelado por el usuario conserva acceso hasta fin de periodo", () => {
    const c = { ...base, status: "active", mpPreapprovalId: "pre_1", cancelAtPeriodEnd: true };
    expect(hasActiveAccess({ ...c, currentPeriodEnd: "2026-11-30" }, now)).toBe(true);
    expect(hasActiveAccess({ ...c, currentPeriodEnd: "2026-11-01" }, now)).toBe(false);
  });

  it("pausado / cancelado / sin suscripción: sin acceso", () => {
    expect(hasActiveAccess({ ...base, status: "paused" }, now)).toBe(false);
    expect(hasActiveAccess({ ...base, status: "cancelled" }, now)).toBe(false);
    expect(hasActiveAccess(null, now)).toBe(false);
  });
});

// ── Webhook completo con BD y Mercado Pago simulados ──

type Sub = {
  id: string;
  tenantId: string;
  plan: string;
  status: string;
  trialEndsAt: Date | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  mpPreapprovalId: string | null;
};

const state: { sub: Sub; tenantStatus: string } = {} as never;
const mp = {
  preapprovals: new Map<string, { id: string; status: string; externalReference: string }>(),
  payments: new Map<string, { id: string; status: string; paymentStatus: string; preapprovalId: string; chargedAt: string | null }>(),
  cancelled: [] as string[],
};

vi.mock("@vitalsync/db", () => {
  const tenantSubscriptions = { __t: "subs" };
  const tenants = { __t: "tenants" };
  return {
    tenantSubscriptions,
    tenants,
    db: {
      query: { tenantSubscriptions: { findFirst: async () => ({ ...state.sub }) } },
      update: (table: { __t: string }) => ({
        set: (values: Record<string, unknown>) => ({
          where: async () => {
            if (table.__t === "subs") Object.assign(state.sub, values);
            else state.tenantStatus = values.status as string;
          },
        }),
      }),
    },
  };
});

vi.mock("@vitalsync/payments/mercadopago-subscriptions", () => ({
  getMpPreapproval: async (id: string) => mp.preapprovals.get(id) ?? null,
  getMpAuthorizedPayment: async (id: string) => mp.payments.get(id) ?? null,
  cancelMpSubscription: async (id: string) => {
    mp.cancelled.push(id);
    return true;
  },
}));

const SECRET = "whsec_test";

function signedRequest(type: string, id: string, opts: { badSig?: boolean; bodyId?: string } = {}) {
  const ts = "1700000000";
  const v1 = crypto
    .createHmac("sha256", SECRET)
    .update(`id:${id.toLowerCase()};request-id:req-1;ts:${ts};`)
    .digest("hex");
  return new Request(`https://app.test/api/webhooks/mercadopago-subscriptions?data.id=${id}&type=${type}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-request-id": "req-1",
      "x-signature": `ts=${ts},v1=${opts.badSig ? "0".repeat(64) : v1}`,
    },
    body: JSON.stringify({ type, action: "updated", data: { id: opts.bodyId ?? id } }),
  });
}

describe("webhook de suscripciones", () => {
  let POST: (r: Request) => Promise<Response>;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-23T15:00:00Z"));
    process.env.MP_WEBHOOK_SECRET = SECRET;
    process.env.MP_ACCESS_TOKEN = "TEST-token";
    state.sub = {
      id: "sub_1",
      tenantId: TENANT,
      plan: "starter",
      status: "trialing",
      trialEndsAt: new Date("2026-11-26T15:00:00Z"),
      currentPeriodStart: "2026-11-19",
      currentPeriodEnd: "2026-11-26",
      cancelAtPeriodEnd: false,
      mpPreapprovalId: null,
    };
    state.tenantStatus = "trial";
    mp.preapprovals.clear();
    mp.payments.clear();
    mp.cancelled = [];
    ({ POST } = await import("@/app/api/webhooks/mercadopago-subscriptions/route"));
  });

  afterEach(() => vi.useRealTimers());

  it("rechaza firma inválida y id del body distinto al firmado", async () => {
    mp.preapprovals.set("pre_1", { id: "pre_1", status: "authorized", externalReference: `${TENANT}:plus` });
    expect((await POST(signedRequest("subscription_preapproval", "pre_1", { badSig: true }))).status).toBe(401);
    expect((await POST(signedRequest("subscription_preapproval", "pre_1", { bodyId: "pre_2" }))).status).toBe(401);
    expect(state.sub.status).toBe("trialing");
  });

  it("autorización desde trial: activa el plan y conserva los días de trial", async () => {
    mp.preapprovals.set("pre_1", { id: "pre_1", status: "authorized", externalReference: `${TENANT}:plus` });
    const res = await POST(signedRequest("subscription_preapproval", "pre_1"));
    expect(res.status).toBe(200);
    expect(state.sub).toMatchObject({ plan: "plus", status: "active", mpPreapprovalId: "pre_1", currentPeriodEnd: "2026-11-26" });
    expect(state.tenantStatus).toBe("active");
  });

  it("pago aprobado extiende un mes desde la fecha del cobro y es idempotente", async () => {
    mp.preapprovals.set("pre_1", { id: "pre_1", status: "authorized", externalReference: `${TENANT}:plus` });
    mp.payments.set("pay_1", { id: "pay_1", status: "processed", paymentStatus: "approved", preapprovalId: "pre_1", chargedAt: "2026-11-23T15:00:00Z" });
    await POST(signedRequest("subscription_authorized_payment", "pay_1"));
    await POST(signedRequest("subscription_authorized_payment", "pay_1"));
    expect(state.sub).toMatchObject({ status: "active", plan: "plus", currentPeriodEnd: "2026-12-23" });
  });

  it("pago rechazado no activa nada", async () => {
    mp.preapprovals.set("pre_1", { id: "pre_1", status: "authorized", externalReference: `${TENANT}:plus` });
    mp.payments.set("pay_x", { id: "pay_x", status: "recycling", paymentStatus: "rejected", preapprovalId: "pre_1", chargedAt: null });
    await POST(signedRequest("subscription_authorized_payment", "pay_x"));
    expect(state.sub.status).toBe("trialing");
  });

  it("cambio de plan: cancela la preapproval anterior en MP (sin doble cobro)", async () => {
    Object.assign(state.sub, { status: "active", plan: "starter", mpPreapprovalId: "pre_old", currentPeriodEnd: "2026-12-10" });
    mp.preapprovals.set("pre_new", { id: "pre_new", status: "authorized", externalReference: `${TENANT}:extra` });
    await POST(signedRequest("subscription_preapproval", "pre_new"));
    expect(mp.cancelled).toEqual(["pre_old"]);
    expect(state.sub).toMatchObject({ plan: "extra", mpPreapprovalId: "pre_new", currentPeriodEnd: "2026-12-10" });

    // El webhook de cancelación de la vieja no debe tocar el acceso.
    mp.preapprovals.set("pre_old", { id: "pre_old", status: "cancelled", externalReference: `${TENANT}:starter` });
    await POST(signedRequest("subscription_preapproval", "pre_old"));
    expect(state.sub).toMatchObject({ status: "active", cancelAtPeriodEnd: false });
  });

  it("cancelación de la vigente: conserva acceso hasta fin de periodo", async () => {
    Object.assign(state.sub, { status: "active", plan: "plus", mpPreapprovalId: "pre_1", currentPeriodEnd: "2026-12-10" });
    mp.preapprovals.set("pre_1", { id: "pre_1", status: "cancelled", externalReference: `${TENANT}:plus` });
    await POST(signedRequest("subscription_preapproval", "pre_1"));
    expect(state.sub).toMatchObject({ status: "active", cancelAtPeriodEnd: true });
    expect(hasActiveAccess(state.sub)).toBe(true);
  });

  it("un cobro aprobado de una preapproval ya cancelada no reactiva", async () => {
    Object.assign(state.sub, { status: "active", mpPreapprovalId: "pre_1", cancelAtPeriodEnd: true, currentPeriodEnd: "2026-11-25" });
    mp.preapprovals.set("pre_1", { id: "pre_1", status: "cancelled", externalReference: `${TENANT}:plus` });
    mp.payments.set("pay_old", { id: "pay_old", status: "processed", paymentStatus: "approved", preapprovalId: "pre_1", chargedAt: "2026-11-23" });
    await POST(signedRequest("subscription_authorized_payment", "pay_old"));
    expect(state.sub).toMatchObject({ cancelAtPeriodEnd: true, currentPeriodEnd: "2026-11-25" });
  });

  it("pausada en MP corta el acceso", async () => {
    Object.assign(state.sub, { status: "active", mpPreapprovalId: "pre_1" });
    mp.preapprovals.set("pre_1", { id: "pre_1", status: "paused", externalReference: `${TENANT}:plus` });
    await POST(signedRequest("subscription_preapproval", "pre_1"));
    expect(state.sub.status).toBe("paused");
    expect(hasActiveAccess(state.sub)).toBe(false);
  });

  it("reanudar una pausada conserva el periodo ya pagado", async () => {
    Object.assign(state.sub, { status: "paused", plan: "plus", mpPreapprovalId: "pre_1", currentPeriodEnd: "2026-12-23" });
    mp.preapprovals.set("pre_1", { id: "pre_1", status: "authorized", externalReference: `${TENANT}:plus` });
    await POST(signedRequest("subscription_preapproval", "pre_1"));
    expect(state.sub).toMatchObject({ status: "active", currentPeriodEnd: "2026-12-23" });
  });

  it("si MP no responde, devuelve 503 para que reintente", async () => {
    const res = await POST(signedRequest("subscription_preapproval", "pre_missing"));
    expect(res.status).toBe(503);
  });
});
