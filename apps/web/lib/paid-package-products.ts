import "server-only";
import { db, clientPackageProducts, clientPackages, clients, servicePackages } from "@vitalsync/db";
import { and, eq, gte, lt } from "drizzle-orm";

/** Cobros separados de productos: una fila por producto pagado, nunca por abono. */
export async function listPaidPackageProducts(tenantId: string, from: Date, to: Date) {
  const rows = await db.select({
    id: clientPackageProducts.id, clientPackageId: clientPackages.id,
    name: clientPackageProducts.name, qty: clientPackageProducts.qty,
    unitPriceCents: clientPackageProducts.unitPriceCents, paidAt: clientPackageProducts.paidAt,
    clientName: clients.name, packageName: servicePackages.name,
  }).from(clientPackageProducts)
    .innerJoin(clientPackages, eq(clientPackages.id, clientPackageProducts.clientPackageId))
    .innerJoin(clients, and(eq(clients.id, clientPackages.clientId), eq(clients.tenantId, tenantId)))
    .innerJoin(servicePackages, and(eq(servicePackages.id, clientPackages.packageId), eq(servicePackages.tenantId, tenantId)))
    .where(and(eq(clientPackages.tenantId, tenantId), gte(clientPackageProducts.paidAt, from), lt(clientPackageProducts.paidAt, to)));
  // No se guardaba método de pago en estas líneas: no atribuirlas a efectivo.
  return rows.map((row) => ({ ...row, paidAt: row.paidAt!, totalCents: row.qty * row.unitPriceCents, method: "unrecorded" as const }));
}
