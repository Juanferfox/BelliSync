import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { createSchemaFixture } from "../helpers/schema-fixture";

const fixture = vi.hoisted(() => ({ tenant: "00000000-0000-4000-8000-000000000001", client: "00000000-0000-4000-8000-000000000002", pkg: "00000000-0000-4000-8000-000000000003", cp: "00000000-0000-4000-8000-000000000004" }));
vi.mock("server-only", () => ({}));
vi.mock("@vitalsync/db", async () => {
  const schema = await import("../../../../packages/db/src/schema");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { createRequire } = await import("node:module");
  const { Pool } = createRequire(new URL("../../../../packages/db/package.json", import.meta.url))("pg");
  const pool = new Pool({ connectionString: process.env.PRODUCT_PAYMENTS_TEST_DATABASE_URL });
  return { ...schema, pool, db: drizzle(pool, { schema }) };
});
const { Pool } = createRequire(new URL("../../../../packages/db/package.json", import.meta.url))("pg");
const url = process.env.PRODUCT_PAYMENTS_TEST_DATABASE_URL;
describe.skipIf(!url)("productos de paquetes cobrados aparte (PostgreSQL)", () => {
  const pool = new Pool({ connectionString: url });
  let receipts: typeof import("@/lib/paid-package-products");
  const from = new Date("2026-10-07T05:00:00Z"), to = new Date("2026-10-08T05:00:00Z");
  beforeAll(async () => {
    await createSchemaFixture(pool);
    await pool.query("INSERT INTO tenants (id,slug,name) VALUES ($1,'cash-fixture','Spa')", [fixture.tenant]);
    await pool.query("INSERT INTO clients (id,tenant_id,name) VALUES ($1,$2,'Cliente del ejemplo')", [fixture.client, fixture.tenant]);
    await pool.query("INSERT INTO service_packages (id,tenant_id,name) VALUES ($1,$2,'Limpieza facial profunda')", [fixture.pkg, fixture.tenant]);
    await pool.query("INSERT INTO client_packages (id,tenant_id,client_id,package_id,paid_cents) VALUES ($1,$2,$3,$4,240000)", [fixture.cp, fixture.tenant, fixture.client, fixture.pkg]);
    await pool.query("INSERT INTO package_payments (tenant_id,client_package_id,amount_cents,method,paid_at) VALUES ($1,$2,210000,'cash','2026-10-07T12:00:00Z'),($1,$2,30000,'cash','2026-10-07T12:00:00Z')", [fixture.tenant, fixture.cp]);
    await pool.query("INSERT INTO client_package_products (client_package_id,name,qty,unit_price_cents,paid_at) VALUES ($1,'Sérum facial',2,45000,'2026-10-07T17:29:00Z'),($1,'Pendiente',1,50000,null),($1,'Pagado otro día',1,80000,'2026-10-06T17:00:00Z')", [fixture.cp]);
    receipts = await import("@/lib/paid-package-products");
  });
  afterAll(async () => { const { pool: appPool } = await import("@vitalsync/db"); await appPool.end(); await pool.end(); });
  it("cuenta los dos sérums una sola vez aunque haya dos abonos", async () => {
    const rows = await receipts.listPaidPackageProducts(fixture.tenant, from, to);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Sérum facial", qty: 2, totalCents: 90000, method: "unrecorded" });
    const { rows: [payments] } = await pool.query("SELECT sum(amount_cents)::int AS total FROM package_payments");
    expect(payments.total + rows.reduce((sum, product) => sum + product.totalCents, 0)).toBe(330000);
  });
  it("excluye pendientes, otros días y otros tenants", async () => {
    expect(await receipts.listPaidPackageProducts(fixture.client, from, to)).toEqual([]);
    expect(await receipts.listPaidPackageProducts(fixture.tenant, new Date("2026-10-06T05:00:00Z"), from))
      .toEqual([expect.objectContaining({ name: "Pagado otro día", totalCents: 80000 })]);
  });
  it("respeta el día de Bogotá cuando UTC ya está en el día siguiente", async () => {
    await pool.query("INSERT INTO client_package_products (client_package_id,name,qty,unit_price_cents,paid_at) VALUES ($1,'Pago nocturno',1,10000,'2026-10-08T03:00:00Z')", [fixture.cp]);
    const rows = await receipts.listPaidPackageProducts(fixture.tenant, from, to);
    expect(rows.map((row) => row.name)).toContain("Pago nocturno");
    expect(await receipts.listPaidPackageProducts(fixture.tenant, to, new Date("2026-10-09T05:00:00Z"))).toEqual([]);
  });
  it("al marcar pendiente deja de contabilizar el producto", async () => {
    await pool.query("UPDATE client_package_products SET paid_at=null WHERE name='Sérum facial'");
    const rows = await receipts.listPaidPackageProducts(fixture.tenant, from, to);
    expect(rows.some((row) => row.name === "Sérum facial")).toBe(false);
  });
});
