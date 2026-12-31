import { pgTable, uuid, timestamp, text, integer, varchar, jsonb } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";
import { agentConversations } from "./agent-conversations";
import { agentMessageRoleEnum } from "./enums";

export const agentMessages = pgTable("agent_messages", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => agentConversations.id, { onDelete: "cascade" }),
  role: agentMessageRoleEnum("role").notNull(),
  content: text("content"),
  toolName: varchar("tool_name", { length: 60 }),
  toolPayload: jsonb("tool_payload"),
  aiModel: varchar("ai_model", { length: 60 }),
  tokensIn: integer("tokens_in"),
  tokensOut: integer("tokens_out"),
  externalId: varchar("external_id", { length: 128 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
