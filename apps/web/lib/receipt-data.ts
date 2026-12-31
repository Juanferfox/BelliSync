import { db, orders, orderItems, payments, products, services, clients, tenants } from "@vitalsync/db";
import { and, eq, desc } from "drizzle-orm";
import { getTenantCurrency, type CurrencyCode } from "@/lib/money";

const METHOD_LABEL: Record<string, string> = {
  cash: "Efectivo",
  transfer: "Transferencia",
  card: "Tarjeta",
};

export type ReceiptLine = { name: string; qty: number; totalCents: number };

export type ReceiptData = {
  businessName: string;
  /** Null si la orden no tiene cliente asignado (venta de mostrador). */
  clientName: string | null;
  /** Null si el cliente no tiene email. Sólo lo necesita el envío por correo. */
  clientEmail: string | null;
  folio: string;
  date: string;
  items: ReceiptLine[];
  totalCents: number;
  method: string;
  currency: CurrencyCode;
};

/**
 * Arma los datos del recibo de una orden. Fuente única para el envío por email
 * y para la descarga en PDF, así ambos comprobantes nunca divergen.
 *
 * A diferencia del envío por correo, NO exige cliente ni email: una venta de
 * mostrador igual debe poder descargar su comprobante.
 */
export async function buildReceiptData(
  orderId: string,
  tenantId: string,
): Promise<ReceiptData | null> {
  const order = await db.query.orders.findFirst({
    where: and(eq(orders.id, orderId), eq(orders.tenantId, tenantId)),
    columns: { id: true, clientId: true, totalCents: true, closedAt: true },
  });
  if (!order) return null;

  const [tenant, client] = await Promise.all([
    db.query.tenants.findFirst({
      where: eq(tenants.id, tenantId),
      columns: { name: true, settings: true },
    }),
    order.clientId
      ? db.query.clients.findFirst({
          where: eq(clients.id, order.clientId),
          columns: { name: true, email: true },
        })
      : Promise.resolve(undefined),
  ]);

  const itemRows = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));

  const [productList, serviceList] = await Promise.all([
    db.query.products.findMany({
      where: eq(products.tenantId, tenantId),
      columns: { id: true, name: true },
    }),
    db.query.services.findMany({
      where: eq(services.tenantId, tenantId),
      columns: { id: true, name: true },
    }),
  ]);
  const productMap = new Map(productList.map((p) => [p.id, p.name]));
  const serviceMap = new Map(serviceList.map((s) => [s.id, s.name]));

  const items: ReceiptLine[] = itemRows.map((it) => ({
    name:
      it.itemType === "custom"
        ? (it.description ?? "Venta personalizada")
        : it.itemType === "product"
          ? (productMap.get(it.itemId ?? "") ?? "Producto")
          : (serviceMap.get(it.itemId ?? "") ?? "Servicio"),
    qty: it.qty,
    totalCents: it.totalCents,
  }));

  // Método del último pago de la orden
  const [lastPayment] = await db
    .select({ gateway: payments.gateway })
    .from(payments)
    .where(eq(payments.orderId, orderId))
    .orderBy(desc(payments.paidAt))
    .limit(1);

  const date = (order.closedAt ?? new Date()).toLocaleDateString("es-CO", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return {
    businessName: tenant?.name ?? "BelliSync",
    clientName: client?.name ?? null,
    clientEmail: client?.email ?? null,
    folio: order.id.slice(0, 8),
    date,
    items,
    totalCents: order.totalCents,
    method: METHOD_LABEL[lastPayment?.gateway ?? ""] ?? "—",
    currency: getTenantCurrency(tenant?.settings as Record<string, unknown> | null),
  };
}
