import { pgTable, uuid, integer, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { services } from "./services";
import { resources } from "./resources";

export const serviceResources = pgTable(
  "service_resources",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
    resourceId: uuid("resource_id")
      .notNull()
      .references(() => resources.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull().default(1),
  },
  (table) => [
    uniqueIndex("service_resources_unique").on(
      table.serviceId,
      table.resourceId,
    ),
  ],
);
