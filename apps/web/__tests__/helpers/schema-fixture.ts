import { is, SQL } from "drizzle-orm";
import { PgTable, PgDialect, getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "../../../../packages/db/src/schema";

/** Esquema desechable de pruebas, sin datos reales ni conexiones de producción. */
export async function createSchemaFixture(connection: { query: (sql: string) => Promise<unknown> }) {
  const tables = Object.values(schema).filter((value): value is PgTable => is(value, PgTable));
  const dialect = new PgDialect();
  const enums = new Map<string, string[]>();
  const quote = (value: string) => "'" + value.replaceAll("'", "''") + "'";
  for (const table of tables) for (const column of getTableConfig(table).columns) {
    if (column.enumValues && column.getSQLType() !== "text") enums.set(column.getSQLType(), column.enumValues);
  }
  for (const [name, values] of enums) await connection.query(`CREATE TYPE "${name}" AS ENUM (${values.map(quote).join(",")})`);
  for (const table of tables) {
    const config = getTableConfig(table);
    const columns = config.columns.map((column) => {
      let def = "";
      if (column.default !== undefined) {
        const value = column.default instanceof SQL ? dialect.sqlToQuery(column.default).sql
          : typeof column.default === "string" ? quote(column.default)
          : typeof column.default === "object" ? quote(column.getSQLType().endsWith("[]") ? "{}" : JSON.stringify(column.default))
          : String(column.default);
        def = ` DEFAULT ${value}`;
      }
      return `"${column.name}" ${column.getSQLType()}${def}${column.notNull ? " NOT NULL" : ""}${column.primary ? " PRIMARY KEY" : ""}`;
    });
    await connection.query(`CREATE TABLE "${config.name}" (${columns.join(",")})`);
  }
}
