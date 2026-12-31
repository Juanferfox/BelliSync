import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { db, payments, orders } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";

// Wompi sends events with a checksum in the body.
// Checksum = SHA256(transaction.id + transaction.status_message +
//                   transaction.amount_in_cents + transaction.currency +
//                   signature.timestamp + WOMPI_EVENTS_SECRET)
function verifyWompiSignature(body: WompiPayload, secret: string): boolean {
  const { data, signature } = body;
  if (!signature?.checksum || !signature.timestamp) return false;

  const txn = data?.transaction;
  if (!txn) return false;

  const str = [
    txn.id,
    txn.status_message ?? "",
    txn.amount_in_cents ?? "",
    txn.currency ?? "",
    signature.timestamp,
    secret,
  ].join("");

  const expected = crypto.createHash("sha256").update(str).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature.checksum));
}

interface WompiPayload {
  data?: {
    transaction?: {
      id: string;
      status: string;
      status_message?: string;
      amount_in_cents?: number;
      currency?: string;
    };
  };
  signature?: { checksum: string; timestamp: number };
}

export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json()) as WompiPayload;

  const eventsSecret = process.env.WOMPI_EVENTS_SECRET;
  if (eventsSecret) {
    if (!verifyWompiSignature(body, eventsSecret)) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  } else {
    // No secret configured — only allow in non-production environments
    if (process.env.NODE_ENV === "production") {
      console.error("[wompi-webhook] WOMPI_EVENTS_SECRET not set in production");
      return NextResponse.json({ error: "Webhook not configured" }, { status: 500 });
    }
  }

  const ref = body.data?.transaction?.id;
  const status = body.data?.transaction?.status;

  if (!ref || !status) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const payment = await db.query.payments.findFirst({
    where: and(eq(payments.gateway, "wompi"), eq(payments.gatewayRef, ref)),
  });

  if (!payment) {
    // Return 200 to stop retries — we don't know this payment
    return NextResponse.json({ ok: true, note: "payment not found" });
  }

  const newStatus =
    status === "APPROVED" ? "completed" : status === "DECLINED" ? "failed" : "pending";

  await db
    .update(payments)
    .set({ status: newStatus, paidAt: newStatus === "completed" ? new Date() : undefined })
    .where(eq(payments.id, payment.id));

  if (newStatus === "completed") {
    await db
      .update(orders)
      .set({ status: "closed", closedAt: new Date() })
      .where(eq(orders.id, payment.orderId));
  }

  return NextResponse.json({ ok: true });
}
