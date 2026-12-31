import { NextRequest, NextResponse } from "next/server";
import { db, payments, orders, tenantPaymentSettings } from "@vitalsync/db";
import { verifyMpSignature } from "@/lib/billing/subscription-rules";
import { decryptSecret } from "@/lib/crypto";
import { and, eq } from "drizzle-orm";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = (await request.json()) as {
    type?: string;
    data?: { id: string };
  };

  if (body.type !== "payment") {
    return NextResponse.json({ ok: true });
  }

  const paymentId = body.data?.id;
  if (!paymentId) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const webhookSecret = process.env.MP_WEBHOOK_SECRET;
  if (webhookSecret) {
    const xSignature = request.headers.get("x-signature") ?? "";
    const requestId = request.headers.get("x-request-id") ?? "";

    // Manifest oficial de MP (con ";" final), compartido con el webhook de suscripciones.
    if (!verifyMpSignature({ dataId: paymentId, requestId, xSignature, secret: webhookSecret })) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  } else {
    if (process.env.NODE_ENV === "production") {
      console.error("[mp-webhook] MP_WEBHOOK_SECRET not set in production");
      return NextResponse.json({ error: "Webhook not configured" }, { status: 500 });
    }
  }

  const payment = await db.query.payments.findFirst({
    where: and(eq(payments.gateway, "mercadopago"), eq(payments.gatewayRef, paymentId)),
  });

  if (!payment) {
    return NextResponse.json({ ok: true, note: "payment not found" });
  }

  // Idempotency: if already completed, skip further processing
  if (payment.status === "completed") {
    return NextResponse.json({ ok: true });
  }

  // Nunca confiar en el aviso: consultar el pago real a Mercado Pago (con el
  // token del negocio si está conectado) y exigir aprobado + mismo monto.
  const order = await db.query.orders.findFirst({
    where: eq(orders.id, payment.orderId),
    columns: { tenantId: true },
  });
  const settings = order
    ? await db.query.tenantPaymentSettings.findFirst({
        where: eq(tenantPaymentSettings.tenantId, order.tenantId),
        columns: { mpAccessToken: true },
      })
    : null;
  let token = process.env.MP_ACCESS_TOKEN ?? "";
  if (settings?.mpAccessToken) {
    try {
      token = decryptSecret(settings.mpAccessToken);
    } catch {
      /* se usa el token de plataforma */
    }
  }
  if (!token) return NextResponse.json({ error: "MP not configured" }, { status: 503 });
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => null);
  if (!res?.ok) return NextResponse.json({ error: "payment lookup failed" }, { status: 503 });
  const mp = (await res.json()) as { status?: string; transaction_amount?: number };
  if (mp.status !== "approved") return NextResponse.json({ ok: true, status: mp.status });
  if (Math.round(Number(mp.transaction_amount ?? 0)) !== payment.amountCents) {
    console.error("[mp-webhook] monto no coincide", paymentId);
    return NextResponse.json({ ok: true, note: "amount mismatch" });
  }

  await db
    .update(payments)
    .set({ status: "completed", paidAt: new Date() })
    .where(eq(payments.id, payment.id));

  await db
    .update(orders)
    .set({ status: "closed", closedAt: new Date() })
    .where(eq(orders.id, payment.orderId));

  return NextResponse.json({ ok: true });
}
