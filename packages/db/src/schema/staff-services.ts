import { pgTable, uuid, integer, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { staff } from "./staff";
import { services } from "./services";

export const staffServices = pgTable(
  "staff_services",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
    // Null = use the service's default price / duration.
    customPriceCents: integer("custom_price_cents"),
    customDurationMinutes: integer("custom_duration_minutes"),
  },
  (table) => [
    uniqueIndex("staff_services_unique").on(table.staffId, table.serviceId),
  ],
);
