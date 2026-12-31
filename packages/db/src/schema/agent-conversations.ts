import { pgTable, uuid, varchar, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";
import { clients } from "./clients";
import { staff } from "./staff";
import { agentChannelEnum, agentModeEnum } from "./enums";

export const agentConversations = pgTable("agent_conversations", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
  phone: varchar("phone", { length: 50 }).notNull(),
  channel: agentChannelEnum("channel").notNull().default("whatsapp"),
  source: varchar("source", { length: 50 }),
  mode: agentModeEnum("mode").notNull().default("bot"),
  humanPausedUntil: timestamp("human_paused_until", { withTimezone: true }),
  assignedStaffId: uuid("assigned_staff_id").references(() => staff.id, { onDelete: "set null" }),
  lastIntent: varchar("last_intent", { length: 80 }),
  lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
