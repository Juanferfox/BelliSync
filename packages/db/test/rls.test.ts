import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { sql } from "drizzle-orm";
import { tenants, memberships, users } from "../src/schema";

const APP_DB_URL =
  "postgresql://vitalsync_app:vitalsync_app_dev@localhost:5432/vitalsync";
const ADMIN_DB_URL =
  "postgresql://vitalsync:vitalsync_dev@localhost:5432/vitalsync";

function createDrizzle(url: string) {
  const pool = new Pool({ connectionString: url });
  return { db: drizzle(pool, { schema: { tenants, memberships, users } }), pool };
}

async function withAppContext<T>(
  tenantId: string,
  fn: (db: ReturnType<typeof drizzle>) => Promise<T>,
): Promise<T> {
  const pool = new Pool({ connectionString: APP_DB_URL });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT set_config('app.current_tenant_id', $1, true)",
      [tenantId],
    );
    const scopedDb = drizzle(client, {
      schema: { tenants, memberships, users },
    });
    const result = await fn(scopedDb);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

describe("RLS — tenant isolation", () => {
  let tenantAId: string;
  let tenantBId: string;
  let userId: string;
  const admin = createDrizzle(ADMIN_DB_URL);

  beforeAll(async () => {
    // Create test data as admin (bypasses RLS)
    const [user] = await admin.db
      .insert(users)
      .values({ email: "rls-test@test.com", name: "RLS Test User" })
      .returning();
    if (!user) throw new Error("Failed to create user");
    userId = user.id;

    const [ta] = await admin.db
      .insert(tenants)
      .values({ slug: "tenant-a-rls", name: "Tenant A" })
      .returning();
    if (!ta) throw new Error("Failed to create tenant A");
    tenantAId = ta.id;

    const [tb] = await admin.db
      .insert(tenants)
      .values({ slug: "tenant-b-rls", name: "Tenant B" })
      .returning();
    if (!tb) throw new Error("Failed to create tenant B");
    tenantBId = tb.id;

    await admin.db.insert(memberships).values({
      tenantId: tenantAId,
      userId,
      role: "owner",
    });
    await admin.db.insert(memberships).values({
      tenantId: tenantBId,
      userId,
      role: "staff",
    });

    // Apply RLS policies
    const rlsPath = new URL(
      "../src/policies/001_rls_base.sql",
      import.meta.url,
    ).pathname;
    const rlsSql = fs.readFileSync(rlsPath, "utf-8");
    await admin.db.execute(sql.raw(rlsSql));
  });

  afterAll(async () => {
    await admin.db.execute(
      sql.raw(
        "ALTER TABLE tenants DISABLE ROW LEVEL SECURITY; ALTER TABLE memberships DISABLE ROW LEVEL SECURITY;",
      ),
    );
    await admin.db.delete(memberships);
    await admin.db.delete(tenants);
    await admin.db.delete(users);
    await admin.pool.end();
  });

  it("query sin contexto RLS retorna 0 rows", async () => {
    const app = createDrizzle(APP_DB_URL);
    const t = await app.db.select().from(tenants);
    const m = await app.db.select().from(memberships);

    expect(t).toHaveLength(0);
    expect(m).toHaveLength(0);

    await app.pool.end();
  });

  it("query con contexto del tenant A retorna solo filas del tenant A", async () => {
    const rows = await withAppContext(tenantAId, async (scopedDb) => {
      return scopedDb.select().from(tenants);
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.slug).toBe("tenant-a-rls");

    const rowsM = await withAppContext(tenantAId, async (scopedDb) => {
      return scopedDb.select().from(memberships);
    });

    expect(rowsM).toHaveLength(1);
    expect(rowsM[0]?.tenantId).toBe(tenantAId);
  });

  it("query con contexto del tenant B retorna solo filas del tenant B", async () => {
    const rows = await withAppContext(tenantBId, async (scopedDb) => {
      return scopedDb.select().from(tenants);
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.slug).toBe("tenant-b-rls");
  });
});
