import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { pool } from "./client";
import * as schema from "./schema/index";

export async function withTenantContext<T>(
  tenantId: string,
  fn: (db: NodePgDatabase<typeof schema>) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Switch to the non-superuser app role so Postgres enforces RLS.
    // vitalsync (superuser) can SET ROLE to any role it owns.
    // SET LOCAL resets automatically at COMMIT / ROLLBACK.
    await client.query("SET LOCAL ROLE vitalsync_app");
    await client.query(
      "SELECT set_config('app.current_tenant_id', $1, true)",
      [tenantId],
    );
    const scopedDb = drizzle(client, { schema });
    const result = await fn(scopedDb);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
