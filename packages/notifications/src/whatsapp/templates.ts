/**
 * WhatsApp message templates for VitalSync.
 * Plain text — no HSM templates required (Evolution API free-form messages).
 */

export interface BookingInfo {
  businessName: string;
  clientName: string;
  serviceName: string;
  date: string; // e.g. "16/05/2026"
  time: string; // e.g. "10:00 AM"
  packageName?: string;
  sessionNumber?: number;
  manageUrl?: string; // link to cancel/reschedule
}

/** Sent immediately after a booking is confirmed. */
export function confirmationMessage(b: BookingInfo): string {
  const lines = [
    `✅ *Cita confirmada — ${b.businessName}*`,
    ``,
    `Hola ${b.clientName}, tu cita ha sido reservada exitosamente.`,
    ``,
    `📋 *Servicio:* ${b.serviceName}`,
    ...(b.packageName && b.sessionNumber ? [`📦 *Paquete:* ${b.packageName}`, `🔢 *Sesión:* ${b.sessionNumber}`] : []),
    `📅 *Fecha:* ${b.date}`,
    `⏰ *Hora:* ${b.time}`,
  ];
  if (b.manageUrl) {
    lines.push(``, `Para cancelar o reagendar: ${b.manageUrl}`);
  }
  lines.push(``, `¡Te esperamos! 💆`);
  return lines.join("\n");
}

/** Sent 24 hours before the appointment. */
export function reminder24hMessage(b: BookingInfo): string {
  const lines = [
    `⏰ *Recordatorio — ${b.businessName}*`,
    ``,
    `Hola ${b.clientName}, te recordamos que mañana tienes una cita.`,
    ``,
    `📋 *Servicio:* ${b.serviceName}`,
    ...(b.packageName && b.sessionNumber ? [`📦 *Paquete:* ${b.packageName}`, `🔢 *Sesión:* ${b.sessionNumber}`] : []),
    `📅 *Fecha:* ${b.date}`,
    `⏰ *Hora:* ${b.time}`,
  ];
  if (b.manageUrl) {
    lines.push(``, `¿Necesitas cancelar? Hazlo aquí: ${b.manageUrl}`);
  }
  lines.push(``, `¡Nos vemos! 😊`);
  return lines.join("\n");
}

/** Sent 2 hours before the appointment. */
export function reminder2hMessage(b: BookingInfo): string {
  const lines = [
    `🔔 *Tu cita es hoy — ${b.businessName}*`,
    ``,
    `Hola ${b.clientName}, en 2 horas tienes tu cita.`,
    ``,
    `📋 *Servicio:* ${b.serviceName}`,
    ...(b.packageName && b.sessionNumber ? [`📦 *Paquete:* ${b.packageName}`, `🔢 *Sesión:* ${b.sessionNumber}`] : []),
    `⏰ *Hora:* ${b.time}`,
    ``,
    `¡Te esperamos pronto! 🌟`,
  ];
  return lines.join("\n");
}
