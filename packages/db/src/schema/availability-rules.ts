import { pgTable, uuid, timestamp, integer, time } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";
import { staff } from "./staff";
import { locations } from "./locations";

export const availabilityRules = pgTable("availability_rules", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  staffId: uuid("staff_id").references(() => staff.id, {
    onDelete: "cascade",
  }),
  locationId: uuid("location_id").references(() => locations.id, {
    onDelete: "cascade",
  }),
  dayOfWeek: integer("day_of_week"),
  startTime: time("start_time").notNull(),
  endTime: time("end_time").notNull(),
  validFrom: timestamp("valid_from", { withTimezone: true }),
  validUntil: timestamp("valid_until", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
