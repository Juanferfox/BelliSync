import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema/index";

// Fail-fast: si DATABASE_URL no está definida el proceso no arranca.
// Mucho mejor que descubrir el error en la primera query con un mensaje críptico.
if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL no está definida. Copia .env.example → .env.local y configúrala."
  );
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // max: 10 (default de pg). Con PgBouncer en producción este valor debe bajar a 2-3.
});

export const db = drizzle(pool, {
  schema,
  logger: process.env.NODE_ENV === "development",
});
