// Punto de entrada de @vitalsync/db
// Importar desde aquí en apps/web: import { db } from "@vitalsync/db"

export { db, pool } from "./client";
export { withTenantContext } from "./rls";
export * from "./schema/index";
