import { pgEnum } from "drizzle-orm/pg-core";

export const tenantStatusEnum = pgEnum("tenant_status", [
  "active",
  "trial",
  "suspended",
  "cancelled",
]);

export const tenantPlanEnum = pgEnum("tenant_plan", [
  "starter",
  "pro",
  "business",
  "enterprise",
]);

export const membershipRoleEnum = pgEnum("membership_role", [
  "owner",
  "admin",
  "staff",
  "reception",
]);

export const bookingStatusEnum = pgEnum("booking_status", [
  "pending",
  "confirmed",
  "in_progress",
  "completed",
  "cancelled",
  "no_show",
]);

export const agentChannelEnum = pgEnum("agent_channel", [
  "whatsapp",
  "facebook",
  "instagram",
  "web",
]);

export const agentModeEnum = pgEnum("agent_mode", [
  "bot",
  "human",
  "closed",
]);

export const agentMessageRoleEnum = pgEnum("agent_message_role", [
  "user",
  "assistant",
  "human",
  "tool",
  "system",
]);

export const clientPackageStatusEnum = pgEnum("client_package_status", [
  "active",
  "completed",
  "cancelled",
  "paused",
]);

export const packageSessionStatusEnum = pgEnum("package_session_status", [
  "pending",
  "completed",
  "skipped",
]);

/**
 * Unidad base de un insumo. TODO el stock y los consumos se guardan SIEMPRE
 * en esta unidad (ml, g o unidades) — el envase ("frasco de 50ml") es solo
 * presentación para comprar/mostrar, nunca la unidad de cálculo.
 */
export const supplyUnitEnum = pgEnum("supply_unit", ["ml", "g", "unidad"]);

export const supplyMovementTypeEnum = pgEnum("supply_movement_type", [
  "purchase", // entrada por compra
  "consumption", // salida automática al completar una cita
  "adjustment", // corrección manual (+/-)
]);
