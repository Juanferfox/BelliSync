import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
  numeric,
  boolean,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";
import { services } from "./services";
import { bookings } from "./bookings";
import { clients } from "./clients";
import { supplyUnitEnum, supplyMovementTypeEnum } from "./enums";

/**
 * Insumos consumibles del negocio (aceites, cremas, medicamentos, guantes…).
 *
 * ESTANDARIZACIÓN: `stockQty`, `minStock` y los consumos se guardan SIEMPRE
 * en la unidad base (`unit`: ml, g o unidad). El envase es informativo:
 * un "frasco de 50ml" se modela como containerLabel="frasco",
 * containerSize=50 — comprar 3 frascos suma 150 (ml) al stock.
 */
export const supplies = pgTable("supplies", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  unit: supplyUnitEnum("unit").notNull(),
  // Tamaño del envase EN unidad base (frasco de 50ml → 50). Null = sin envase.
  containerSize: numeric("container_size", { precision: 12, scale: 2 }),
  // Nombre del envase: "frasco", "tubo", "caja", "galón"…
  containerLabel: varchar("container_label", { length: 60 }),
  // Stock actual en unidad base (NUNCA en envases).
  stockQty: numeric("stock_qty", { precision: 14, scale: 2 })
    .notNull()
    .default("0"),
  // Umbral de alerta en unidad base. Al cruzarlo se avisa por email al dueño.
  minStock: numeric("min_stock", { precision: 14, scale: 2 })
    .notNull()
    .default("0"),
  // Costo por envase (o por unidad base si no hay envase). Informativo.
  costCents: integer("cost_cents"),
  // Anti-spam de alertas: solo se reenvía el correo cuando el stock volvió a
  // estar por encima del mínimo y cruzó el umbral otra vez.
  lowStockNotifiedAt: timestamp("low_stock_notified_at", { withTimezone: true }),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/**
 * Receta de un servicio: cuánto insumo consume cada prestación.
 * Vincular insumos a un servicio es OPCIONAL (hay servicios sin insumos).
 */
export const serviceSupplies = pgTable(
  "service_supplies",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
    supplyId: uuid("supply_id")
      .notNull()
      .references(() => supplies.id, { onDelete: "cascade" }),
    // Cantidad consumida por cada servicio, en unidad base del insumo.
    qtyPerService: numeric("qty_per_service", { precision: 12, scale: 2 })
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("service_supplies_service_supply_uq").on(t.serviceId, t.supplyId)],
);

/** Kardex del insumo: cada entrada/salida queda registrada. */
export const supplyMovements = pgTable("supply_movements", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  supplyId: uuid("supply_id")
    .notNull()
    .references(() => supplies.id, { onDelete: "cascade" }),
  type: supplyMovementTypeEnum("type").notNull(),
  // Delta firmado en unidad base: compra +150, consumo -10, ajuste ±X.
  delta: numeric("delta", { precision: 14, scale: 2 }).notNull(),
  /**
   * Costo CONGELADO al momento del movimiento, por unidad base. Sin esto el
   * costo de una sesión se recalcularía con el precio de hoy y los meses ya
   * cerrados cambiarían solos al subir un proveedor.
   */
  unitCostCents: numeric("unit_cost_cents", { precision: 14, scale: 4 }),
  /** Costo total de la línea, redondeado a centavos. */
  totalCostCents: integer("total_cost_cents"),
  note: text("note"),
  // Cita que originó el consumo automático (si aplica).
  bookingId: uuid("booking_id").references(() => bookings.id, {
    onDelete: "set null",
  }),
  // Servicio que originó el consumo (auto por receta o gasto manual).
  serviceId: uuid("service_id").references(() => services.id, {
    onDelete: "set null",
  }),
  // Cliente al que se le aplicó el insumo (trazabilidad).
  clientId: uuid("client_id").references(() => clients.id, {
    onDelete: "set null",
  }),
  // Origen genérico del movimiento: 'booking' | 'order' | 'client_package_session' | 'manual'.
  refType: varchar("ref_type", { length: 50 }),
  refId: uuid("ref_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
