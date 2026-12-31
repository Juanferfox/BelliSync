import { NextResponse } from "next/server";
import { db, tenantSubscriptions, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import {
  getMpPreapproval,
  getMpAuthorizedPayment,
  cancelMpSubscription,
} from "@vitalsync/payments/mercadopago-subscriptions";
import {
  addOneMonth,
  maxIsoDate,
  parseExternalRef,
  todayIso,
  verifyMpSignature,
  type PlanId,
} from "@/lib/billing/subscription-rules";

type MpBody = {
  type?: string;
  action?: string;
  data?: { id?: string | number };
};

/** 5xx → Mercado Pago reintenta la notificación más tarde. */
function retryLater(reason: string) {
  console.error("[mp-subscriptions] retry:", reason);
  return NextResponse.json({ error: reason }, { status: 503 });
}

async function loadSub(tenantId: string) {
  return db.query.tenantSubscriptions.findFirst({
    where: eq(tenantSubscriptions.tenantId, tenantId),
  });
}

/**
 * Vincula la preapproval autorizada al tenant y aplica el plan.
 * Si el tenant ya tenía OTRA preapproval (cambio de plan), se cancela en MP
 * para no cobrar dos veces.
 *
 * `periodEnd`: hasta cuándo queda pagado. En la autorización (antes del primer
 * cobro) no extendemos: se conserva lo que quede de trial/periodo y la gracia
 * cubre el primer cobro. Cada pago aprobado lo extiende un mes.
 */
async function applyAuthorized(params: {
  tenantId: string;
  preapprovalId: string;
  plan: PlanId;
  paidUntil?: string;
}) {
  const sub = await loadSub(params.tenantId);
  if (!sub) return;

  const previousId = sub.mpPreapprovalId;
  if (previousId && previousId !== params.preapprovalId) {
    const ok = await cancelMpSubscription(previousId);
    if (!ok) console.error("[mp-subscriptions] no se pudo cancelar la preapproval anterior", previousId);
  }

  const today = todayIso();
  const trialEnd = sub.status === "trialing" && sub.trialEndsAt ? todayIso(sub.trialEndsAt) : null;
  // Un periodo ya pagado (activo, pausado o con cancelación programada) se
  // conserva al re-autorizar; solo el trial usa trialEndsAt.
  const paidEnd = sub.status === "trialing" ? null : sub.currentPeriodEnd;
  const baseEnd = maxIsoDate(trialEnd, maxIsoDate(paidEnd, today));
  const currentPeriodEnd = params.paidUntil ? maxIsoDate(baseEnd, params.paidUntil) : baseEnd;

  await db
    .update(tenantSubscriptions)
    .set({
      plan: params.plan,
      status: "active",
      cancelAtPeriodEnd: false,
      mpPreapprovalId: params.preapprovalId,
      currentPeriodStart: sub.status === "trialing" ? today : sub.currentPeriodStart,
      currentPeriodEnd,
    })
    .where(eq(tenantSubscriptions.id, sub.id));

  await db.update(tenants).set({ status: "active" }).where(eq(tenants.id, params.tenantId));
}

export async function POST(request: Request): Promise<NextResponse> {
  const secret = process.env.MP_WEBHOOK_SECRET;
  const url = new URL(request.url);
  const queryId = url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "";

  let body: MpBody;
  try {
    body = (await request.json()) as MpBody;
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const bodyId = body.data?.id != null ? String(body.data.id) : "";
  const dataId = queryId || bodyId;

  if (secret) {
    const ok = verifyMpSignature({
      dataId,
      requestId: request.headers.get("x-request-id") ?? "",
      xSignature: request.headers.get("x-signature") ?? "",
      secret,
    });
    // El id firmado (query) debe ser el mismo que procesamos (body).
    if (!ok || (queryId && bodyId && queryId !== bodyId)) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Webhook secret not configured" }, { status: 500 });
  }

  if (body.type !== "subscription_authorized_payment" && body.type !== "subscription_preapproval") {
    return NextResponse.json({ ok: true });
  }
  if (!dataId) return NextResponse.json({ error: "Invalid" }, { status: 400 });

  const mpConfigured = !!process.env.MP_ACCESS_TOKEN;

  // ── Cambio de estado de la preapproval (autorizada / pausada / cancelada) ──
  // Nunca confiamos en `action`: consultamos el estado real a MP.
  if (body.type === "subscription_preapproval") {
    const pre = await getMpPreapproval(dataId);
    if (!pre) return mpConfigured ? retryLater("preapproval lookup failed") : NextResponse.json({ ok: true });

    const ref = parseExternalRef(pre.externalReference);
    if (!ref) return NextResponse.json({ ok: true }); // no es nuestra

    if (pre.status === "authorized") {
      await applyAuthorized({ tenantId: ref.tenantId, preapprovalId: pre.id, plan: ref.plan });
      return NextResponse.json({ ok: true });
    }

    const sub = await loadSub(ref.tenantId);
    // Solo nos importa la preapproval vigente; una vieja (reemplazada por un
    // cambio de plan) que se cancela no debe tocar el acceso.
    if (!sub || sub.mpPreapprovalId !== pre.id) return NextResponse.json({ ok: true });

    if (pre.status === "cancelled") {
      // Conserva el acceso hasta el fin del periodo ya pagado.
      await db
        .update(tenantSubscriptions)
        .set({ cancelAtPeriodEnd: true })
        .where(eq(tenantSubscriptions.id, sub.id));
    } else if (pre.status === "paused") {
      await db
        .update(tenantSubscriptions)
        .set({ status: "paused" })
        .where(eq(tenantSubscriptions.id, sub.id));
    }
    return NextResponse.json({ ok: true });
  }

  // ── Cobro recurrente (authorized_payment) ──
  const payment = await getMpAuthorizedPayment(dataId);
  if (!payment) return mpConfigured ? retryLater("authorized_payment lookup failed") : NextResponse.json({ ok: true });
  if (!payment.preapprovalId || payment.paymentStatus !== "approved") {
    // rejected / pending: MP reintenta; el acceso cae solo tras la gracia.
    return NextResponse.json({ ok: true });
  }

  const pre = await getMpPreapproval(payment.preapprovalId);
  if (!pre) return retryLater("preapproval lookup failed");
  const ref = parseExternalRef(pre.externalReference);
  if (!ref) return NextResponse.json({ ok: true });
  // Un cobro viejo de una preapproval ya cancelada no reactiva nada.
  if (pre.status !== "authorized") return NextResponse.json({ ok: true });

  // Periodo derivado de la fecha del cobro → idempotente ante reintentos.
  const chargedOn = payment.chargedAt ? payment.chargedAt.slice(0, 10) : todayIso();
  await applyAuthorized({
    tenantId: ref.tenantId,
    preapprovalId: pre.id,
    plan: ref.plan,
    paidUntil: addOneMonth(chargedOn),
  });

  return NextResponse.json({ ok: true });
}
