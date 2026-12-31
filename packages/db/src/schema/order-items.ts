import { pgTable, uuid, varchar, integer, text } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { orders } from "./orders";
import { bookings } from "./bookings";

export const orderItems = pgTable("order_items", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  // 'service' | 'product' | 'custom' (venta personalizada sin catálogo).
  itemType: varchar("item_type", { length: 20 }).notNull(),
  // Null cuando itemType='custom' (concepto libre, sin servicio/producto).
  itemId: uuid("item_id"),
  // Concepto libre para ventas personalizadas (cuando no hay itemId).
  description: text("description"),
  qty: integer("qty").notNull().default(1),
  unitPriceCents: integer("unit_price_cents").notNull(),
  totalCents: integer("total_cents").notNull(),
  bookingId: uuid("booking_id").references(() => bookings.id, {
    onDelete: "set null",
  }),
  staffId: text("staff_id"),
});
