/**
 * Configuración del abono previo y de los avisos de agendamiento del chatbot.
 * Vive en `tenants.settings.botDeposit` (JSONB, sin migración). Valores en
 * pesos enteros (mismo criterio que `*_cents` del proyecto).
 */

export interface BotDepositConfig {
  /** Si true, el bot pide abono + comprobante antes de crear la cita. */
  enabled: boolean;
  /** Monto del abono en pesos enteros. */
  amount: number;
  bankName: string;
  accountType: "ahorros" | "corriente" | "";
  accountNumber: string;
  accountHolder: string;
  /** Llave (Bre-B, celular, correo, etc.). */
  key: string;
  /** URL pública de la imagen del QR de pago. */
  qrUrl: string;
  /** Hasta 2 números que reciben aviso de cada cita agendada por el bot. */
  notifyPhones: string[];
}

export const DEFAULT_DEPOSIT_CONFIG: BotDepositConfig = {
  enabled: false,
  amount: 0,
  bankName: "Bancolombia",
  accountType: "",
  accountNumber: "",
  accountHolder: "",
  key: "",
  qrUrl: "",
  notifyPhones: [],
};

export function readDepositConfig(
  settings: Record<string, unknown> | null | undefined,
): BotDepositConfig {
  const raw = (settings?.botDeposit ?? {}) as Partial<BotDepositConfig>;
  const phones = Array.isArray(raw.notifyPhones)
    ? raw.notifyPhones.map((p) => String(p).replace(/\D/g, "")).filter(Boolean).slice(0, 2)
    : [];
  return {
    enabled: raw.enabled === true,
    amount: Number.isFinite(raw.amount) ? Math.max(0, Math.round(Number(raw.amount))) : 0,
    bankName: String(raw.bankName ?? DEFAULT_DEPOSIT_CONFIG.bankName).slice(0, 60),
    accountType: raw.accountType === "ahorros" || raw.accountType === "corriente" ? raw.accountType : "",
    accountNumber: String(raw.accountNumber ?? "").slice(0, 40),
    accountHolder: String(raw.accountHolder ?? "").slice(0, 80),
    key: String(raw.key ?? "").slice(0, 80),
    qrUrl: String(raw.qrUrl ?? ""),
    notifyPhones: phones,
  };
}

/** ¿Hay al menos un medio de pago configurado (cuenta, llave o QR)? */
export function hasPaymentMethod(c: BotDepositConfig): boolean {
  return !!(c.accountNumber || c.key || c.qrUrl);
}

/** El abono solo se exige si está activo, con monto > 0 y un medio de pago. */
export function depositRequired(c: BotDepositConfig): boolean {
  return c.enabled && c.amount > 0 && hasPaymentMethod(c);
}

/** Texto con los datos de pago para enviar al cliente. */
export function buildPaymentInstructions(c: BotDepositConfig, amountLabel: string): string {
  const lines = [`💳 Para reservar tu cita necesitamos un abono de *${amountLabel}*.`, ""];
  if (c.accountNumber) {
    const type = c.accountType ? ` ${c.accountType}` : "";
    lines.push(`🏦 *${c.bankName || "Banco"}* — cuenta${type}: *${c.accountNumber}*`);
    if (c.accountHolder) lines.push(`👤 Titular: ${c.accountHolder}`);
  }
  if (c.key) lines.push(`🔑 Llave: *${c.key}*`);
  if (c.qrUrl) lines.push("📲 También puedes pagar con el código QR que te enviamos.");
  lines.push("", "Cuando pagues, envíame aquí la *foto o captura del comprobante* y continúo con tu cita.");
  return lines.join("\n");
}
