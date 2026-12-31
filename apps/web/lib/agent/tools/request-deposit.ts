import "server-only";
import { db, clients, services, staff } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import {
  buildPaymentInstructions,
  depositRequired,
  type BotDepositConfig,
} from "../deposit-config";

export const requestDepositTool = {
  name: "request_deposit" as const,
  description:
    "Solicita el abono previo: devuelve los datos de pago (cuenta, llave, QR) que debes enviar al cliente. Llamar cuando el cliente confirma el resumen de la cita y el negocio exige abono. No crea la cita.",
  input_schema: { type: "object" as const, properties: {}, required: [] as string[] },
};

export function runRequestDeposit(
  config: BotDepositConfig,
  currency: CurrencyCode,
): { text: string; qrUrl: string | null } | { error: string } {
  if (!depositRequired(config)) {
    return { error: "Este negocio no exige abono. Continúa con create_booking." };
  }
  const text = buildPaymentInstructions(config, formatMoney(config.amount, currency));
  return { text, qrUrl: config.qrUrl || null };
}

/** Texto del aviso al equipo cuando el bot agenda una cita. */
export async function buildStaffBookingNotice(params: {
  tenantId: string;
  tenantName: string;
  tz: string;
  clientId: string;
  serviceId: string;
  staffId: string;
  startAt: string;
  clientPhone: string;
  deposit: { amountLabel: string; hasReceipt: boolean } | null;
}): Promise<string> {
  const { tenantId } = params;
  const [client] = await db
    .select({ name: clients.name, phone: clients.phone })
    .from(clients)
    .where(and(eq(clients.id, params.clientId), eq(clients.tenantId, tenantId)));
  const [svc] = await db
    .select({ name: services.name })
    .from(services)
    .where(and(eq(services.id, params.serviceId), eq(services.tenantId, tenantId)));
  const [member] = await db
    .select({ name: staff.name })
    .from(staff)
    .where(and(eq(staff.id, params.staffId), eq(staff.tenantId, tenantId)));

  const when = new Intl.DateTimeFormat("es-CO", {
    timeZone: params.tz,
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(params.startAt));

  const contact = client?.phone || params.clientPhone.replace(/@.*/, "");
  const lines = [
    `📅 *Nueva cita agendada por el asistente* — ${params.tenantName}`,
    `👤 Cliente: ${client?.name ?? "—"} (${contact})`,
    `📋 Servicio: ${svc?.name ?? "—"}`,
    `👩‍⚕️ Especialista: ${member?.name ?? "—"}`,
    `🕒 ${when}`,
  ];
  if (params.deposit) {
    lines.push(
      params.deposit.hasReceipt
        ? `💳 Abono de ${params.deposit.amountLabel}: comprobante recibido (adjunto). *Verifica que el pago haya llegado.*`
        : `💳 Abono de ${params.deposit.amountLabel}: sin comprobante.`,
    );
  }
  return lines.join("\n");
}
