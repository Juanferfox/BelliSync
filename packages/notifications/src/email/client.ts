import { Resend } from "resend";
import { render } from "@react-email/components";
import { db, notificationLog } from "@vitalsync/db";
import { BookingConfirmedEmail, BookingReminderEmail } from "./templates/booking";

type TemplateName = "booking_confirmed" | "booking_reminder";

interface EmailParams {
  businessName: string;
  clientName: string;
  serviceName: string;
  date: string;
  time: string;
  duration?: string;
  bookingId?: string;
}

const templates: Record<
  TemplateName,
  (props: EmailParams) => React.ReactElement
> = {
  booking_confirmed: (p) =>
    BookingConfirmedEmail({
      ...p,
      duration: p.duration ?? "",
      bookingId: p.bookingId ?? "",
    }),
  booking_reminder: (p) =>
    BookingReminderEmail({
      businessName: p.businessName,
      clientName: p.clientName,
      serviceName: p.serviceName,
      date: p.date,
      time: p.time,
    }),
};

const resend = new Resend(process.env.RESEND_API_KEY ?? "re_test");

async function logDelivery(
  tenantId: string,
  bookingId: string | undefined,
  channel: string,
  templateName: string,
  recipient: string,
  status: string,
  response?: unknown,
) {
  await db.insert(notificationLog).values({
    tenantId,
    bookingId: bookingId ?? null,
    channel,
    templateName,
    recipient,
    status,
    gatewayResponse: response ? (response as Record<string, unknown>) : undefined,
  });
}

export async function sendEmail(
  tenantId: string,
  to: string,
  templateName: TemplateName,
  params: EmailParams,
  bookingId?: string,
): Promise<void> {
  const template = templates[templateName];
  const html = await render(template(params));

  try {
    const result = await resend.emails.send({
      from: process.env.EMAIL_FROM ?? "BelliSync <noreply@vitalsync.app>",
      to,
      subject:
        templateName === "booking_confirmed"
          ? `Booking confirmed — ${params.businessName}`
          : `Reminder: ${params.serviceName} at ${params.businessName}`,
      html,
    });

    if (result.error) {
      await logDelivery(tenantId, bookingId, "email", templateName, to, "failed", result.error);
    } else {
      await logDelivery(tenantId, bookingId, "email", templateName, to, "sent", result.data);
    }
  } catch (error) {
    await logDelivery(tenantId, bookingId, "email", templateName, to, "failed", error);
  }
}

// ── Recibo de pago (comprobante de cortesía, NO factura electrónica) ───────────

export interface ReceiptItem {
  name: string;
  qty: number;
  totalCents: number; // en pesos enteros (convención CO del proyecto)
}

export interface ReceiptInfo {
  businessName: string;
  clientName: string;
  folio: string;
  date: string;
  items: ReceiptItem[];
  totalCents: number;
  method: string; // "Efectivo" | "Transferencia" | "Tarjeta"
}

const fmtCop = (n: number) => "$" + new Intl.NumberFormat("es-CO").format(n);
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function receiptHtml(info: ReceiptInfo): string {
  const rows = info.items
    .map(
      (i) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;color:#333;font-size:14px">${esc(i.name)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;color:#666;font-size:14px;text-align:center">${i.qty}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;color:#333;font-size:14px;text-align:right;font-weight:600">${fmtCop(i.totalCents)}</td>
      </tr>`,
    )
    .join("");

  return `
  <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#111">
    <h2 style="margin:0 0 4px;font-size:20px;font-weight:800">${esc(info.businessName)}</h2>
    <p style="margin:0 0 20px;color:#888;font-size:13px">Recibo de pago · Folio ${esc(info.folio)} · ${esc(info.date)}</p>

    <p style="margin:0 0 16px;color:#444;font-size:15px">Hola ${esc(info.clientName)}, gracias por tu compra. Este es el detalle:</p>

    <table style="width:100%;border-collapse:collapse;margin:0 0 8px">
      <thead>
        <tr>
          <th style="text-align:left;padding:8px 0;border-bottom:2px solid #111;font-size:12px;color:#888;text-transform:uppercase">Detalle</th>
          <th style="text-align:center;padding:8px 0;border-bottom:2px solid #111;font-size:12px;color:#888;text-transform:uppercase">Cant.</th>
          <th style="text-align:right;padding:8px 0;border-bottom:2px solid #111;font-size:12px;color:#888;text-transform:uppercase">Importe</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>

    <table style="width:100%;border-collapse:collapse;margin:8px 0 24px">
      <tr>
        <td style="padding:10px 0;font-size:17px;font-weight:800">Total</td>
        <td style="padding:10px 0;font-size:17px;font-weight:800;text-align:right">${fmtCop(info.totalCents)}</td>
      </tr>
      <tr>
        <td style="font-size:13px;color:#666">Método de pago</td>
        <td style="font-size:13px;color:#666;text-align:right">${esc(info.method)}</td>
      </tr>
    </table>

    <p style="margin:0;color:#aaa;font-size:12px;line-height:1.5">
      Este es un comprobante de pago de cortesía y no constituye una factura electrónica con validez fiscal.
    </p>
  </div>`;
}

/**
 * Envía un recibo de pago por email (Resend). Comprobante de cortesía.
 */
export async function sendReceiptEmail(
  tenantId: string,
  to: string,
  info: ReceiptInfo,
): Promise<{ success: true } | { error: string }> {
  try {
    const result = await resend.emails.send({
      from: process.env.EMAIL_FROM ?? "BelliSync <noreply@vitalsync.app>",
      to,
      subject: `Recibo de pago — ${info.businessName}`,
      html: receiptHtml(info),
    });

    if (result.error) {
      await logDelivery(tenantId, undefined, "email", "payment_receipt", to, "failed", result.error);
      return { error: "No se pudo enviar el recibo" };
    }
    await logDelivery(tenantId, undefined, "email", "payment_receipt", to, "sent", result.data);
    return { success: true };
  } catch (error) {
    await logDelivery(tenantId, undefined, "email", "payment_receipt", to, "failed", error);
    return { error: "No se pudo enviar el recibo" };
  }
}

/* ── Alerta de stock bajo de insumos ────────────────────────────────────── */

export interface LowStockInfo {
  businessName: string;
  supplyName: string;
  /** Stock actual ya formateado, ej: "40 ml (0,8 frascos)". */
  stockLabel: string;
  /** Mínimo configurado ya formateado, ej: "50 ml". */
  minLabel: string;
}

function lowStockHtml(info: LowStockInfo): string {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0F172A;">
    <h2 style="margin:0 0 4px;">⚠️ Insumo por agotarse</h2>
    <p style="margin:0 0 16px;color:#475569;">${esc(info.businessName)}</p>
    <div style="border:1px solid #E2E8F0;border-radius:12px;padding:16px;">
      <p style="margin:0 0 8px;font-size:16px;"><strong>${esc(info.supplyName)}</strong></p>
      <p style="margin:0 0 4px;">Stock actual: <strong style="color:#DC2626;">${esc(info.stockLabel)}</strong></p>
      <p style="margin:0;">Mínimo configurado: <strong>${esc(info.minLabel)}</strong></p>
    </div>
    <p style="margin:16px 0 0;color:#475569;font-size:14px;">
      Te recomendamos reponer este insumo lo antes posible para no afectar tus
      servicios. Puedes registrar la compra en Configuración → Insumos.
    </p>
    <p style="margin:16px 0 0;color:#94A3B8;font-size:12px;">Enviado automáticamente por BelliSync.</p>
  </div>`;
}

/**
 * Aviso al dueño del negocio cuando un insumo cruza su stock mínimo.
 * Falla en silencio (solo log) — nunca debe romper el flujo de citas.
 */
export async function sendLowStockEmail(
  tenantId: string,
  to: string,
  info: LowStockInfo,
): Promise<{ success: true } | { error: string }> {
  try {
    const result = await resend.emails.send({
      from: process.env.EMAIL_FROM ?? "BelliSync <noreply@vitalsync.app>",
      to,
      subject: `⚠️ Stock bajo: ${info.supplyName} — ${info.businessName}`,
      html: lowStockHtml(info),
    });

    if (result.error) {
      await logDelivery(tenantId, undefined, "email", "supply_low_stock", to, "failed", result.error);
      return { error: "No se pudo enviar la alerta" };
    }
    await logDelivery(tenantId, undefined, "email", "supply_low_stock", to, "sent", result.data);
    return { success: true };
  } catch (error) {
    await logDelivery(tenantId, undefined, "email", "supply_low_stock", to, "failed", error);
    return { error: "No se pudo enviar la alerta" };
  }
}
