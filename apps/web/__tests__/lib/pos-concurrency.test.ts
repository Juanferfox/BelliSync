import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
const { Pool } = createRequire(new URL("../../../../packages/db/package.json", import.meta.url))("pg");
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { SQL } from "drizzle-orm";
import { orders, orderItems, products, services, stockMovements } from "../../../../packages/db/src/schema";

// Ejecutar únicamente contra una base de prueba desechable. No usa DATABASE_URL.
const url = process.env.POS_TEST_DATABASE_URL;
const fixture = vi.hoisted(() => ({
  tenant: "00000000-0000-4000-8000-000000000001",
  order: "00000000-0000-4000-8000-000000000002",
  location: "00000000-0000-4000-8000-000000000003",
  product: "00000000-0000-4000-8000-000000000004",
  service: "00000000-0000-4000-8000-000000000005",
  product2: "00000000-0000-4000-8000-000000000006",
}));

vi.mock("@vitalsync/db", async () => {
  const schema = await import("../../../../packages/db/src/schema");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { createRequire } = await import("node:module");
  const { Pool } = createRequire(new URL("../../../../packages/db/package.json", import.meta.url))("pg");
  const pool = new Pool({ connectionString: process.env.POS_TEST_DATABASE_URL });
  return { ...schema, pool, db: drizzle(pool, { schema }) };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/require-membership", () => ({
  requireMembership: async () => ({ tenantId: fixture.tenant, userId: "test-user" }),
}));
vi.mock("@vitalsync/notifications", () => ({ sendReceiptEmail: vi.fn() }));
vi.mock("@/lib/supplies-consumption", () => ({ consumeSuppliesForServices: vi.fn() }));
vi.mock("@/lib/receipt-data", () => ({ buildReceiptData: vi.fn() }));

// PostgreSQL real: protege la carrera entre SUM y el UPDATE de órdenes.
describe.skipIf(!url)("adiciones concurrentes al POS (PostgreSQL)", () => {
  const pool = new Pool({ connectionString: url });
  let actions: typeof import("@/app/(tenant)/pos/actions");
  beforeAll(async () => {
    const dialect = new PgDialect();
    for (const table of [orders, orderItems, products, services, stockMovements]) {
      const config = getTableConfig(table);
      const columns = config.columns.map((column) => {
        let def = "";
        if (column.default !== undefined) {
          const value = column.default instanceof SQL
            ? dialect.sqlToQuery(column.default).sql
            : typeof column.default === "string"
              ? "'" + column.default.replaceAll("'", "''") + "'"
              : String(column.default);
          def = ` DEFAULT ${value}`;
        }
        return `"${column.name}" ${column.getSQLType()}${def}${column.notNull ? " NOT NULL" : ""}${column.primary ? " PRIMARY KEY" : ""}`;
      });
      await pool.query(`CREATE TABLE "${config.name}" (${columns.join(",")})`);
    }
    // Amplía la ventana de concurrencia para reproducir sumas con snapshots distintos.
    await pool.query(`CREATE FUNCTION delay_order_update() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN PERFORM pg_sleep(0.05); RETURN NEW; END $$`);
    await pool.query("CREATE TRIGGER delay_order_update BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION delay_order_update()");
    actions = await import("@/app/(tenant)/pos/actions");
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE orders, order_items, products, services, stock_movements");
    await pool.query("INSERT INTO orders (id, tenant_id, location_id) VALUES ($1,$2,$3)", [fixture.order, fixture.tenant, fixture.location]);
    await pool.query("INSERT INTO products (id,tenant_id,name,price_cents,stock_qty) VALUES ($1,$2,'Producto',20000,20)", [fixture.product, fixture.tenant]);
    await pool.query("INSERT INTO products (id,tenant_id,name,price_cents,stock_qty) VALUES ($1,$2,'Otro producto',10000,20)", [fixture.product2, fixture.tenant]);
    await pool.query("INSERT INTO services (id,tenant_id,name,duration_minutes,price_cents) VALUES ($1,$2,'Servicio',60,30000)", [fixture.service, fixture.tenant]);
  });
  afterAll(async () => {
    const { pool: appPool } = await import("@vitalsync/db");
    await appPool.end();
    await pool.end();
  });
  it("suma productos distintos y servicios agregados simultáneamente", async () => {
    const results = await Promise.all([
      actions.addProductItem(fixture.order, fixture.product, 2),
      actions.addServiceSaleItem(fixture.order, fixture.service, 1),
      actions.addProductItem(fixture.order, fixture.product2, 3),
    ]);
    expect(results).toEqual([{ success: true }, { success: true }, { success: true }]);
    const { rows: [order] } = await pool.query("SELECT subtotal_cents,total_cents FROM orders");
    expect(order).toEqual({ subtotal_cents: 100000, total_cents: 100000 });
    const { rows: [items] } = await pool.query("SELECT sum(total_cents)::int AS total FROM order_items");
    expect(items.total).toBe(order.total_cents);
  });
  it("acumula el mismo producto sin perder cantidades ni duplicar líneas", async () => {
    const results = await Promise.all([
      actions.addProductItem(fixture.order, fixture.product, 2),
      actions.addProductItem(fixture.order, fixture.product, 3),
    ]);
    expect(results).toEqual([{ success: true }, { success: true }]);
    const { rows } = await pool.query("SELECT qty,total_cents FROM order_items WHERE item_type='product'");
    expect(rows).toEqual([{ qty: 5, total_cents: 100000 }]);
    const { rows: [stock] } = await pool.query("SELECT stock_qty FROM products WHERE id=$1", [fixture.product]);
    expect(stock.stock_qty).toBe(15);
  });
  it("revierte ítems y stock si falla la venta", async () => {
    expect(await actions.addProductItem(fixture.order, fixture.product, 21)).toHaveProperty("error");
    const { rows: [order] } = await pool.query("SELECT total_cents FROM orders");
    expect(order.total_cents).toBe(0);
    const { rows: [stock] } = await pool.query("SELECT stock_qty FROM products WHERE id=$1", [fixture.product]);
    expect(stock.stock_qty).toBe(20);
    const { rows: [items] } = await pool.query("SELECT count(*)::int AS count FROM order_items");
    expect(items.count).toBe(0);
  });
  it("rechaza cantidades inválidas sin alterar la orden", async () => {
    for (const qty of [0, -1, 1.5, NaN]) {
      expect(await actions.addProductItem(fixture.order, fixture.product, qty)).toEqual({ error: "Cantidad inválida" });
    }
  });
});
