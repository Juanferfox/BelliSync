"use server";

import { db, bookings, bookingServices, clientPackageSessions, orderItems, orders } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import {
  listActiveSupplies,
  previewSuppliesForServices,
  type SupplyPreviewLine,
} from "@/lib/supplies-consumption";

/**
 * Precarga del diálogo de ajuste de insumos. Devuelve lo que la receta
 * descontaría (sugerencia) más el catálogo completo, para poder agregar un
 * insumo que no estaba recetado. No modifica nada.
 */
export type SupplyAdjustPreview = {
  suggested: SupplyPreviewLine[];
  catalog: SupplyPreviewLine[];
};

export type SupplySource =
  | { kind: "booking"; id: string }
  | { kind: "package_session"; id: string }
  | { kind: "order"; id: string };

export async function getSupplyAdjustPreview(
  source: SupplySource,
): Promise<SupplyAdjustPreview | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  const counts = new Map<string, number>();

  if (source.kind === "booking") {
    const booking = await db.query.bookings.findFirst({
      where: and(eq(bookings.id, source.id), eq(bookings.tenantId, member.tenantId)),
      columns: { id: true },
    });
    if (!booking) return { error: "Cita no encontrada" };

    const rows = await db
      .select({ serviceId: bookingServices.serviceId })
      .from(bookingServices)
      .where(eq(bookingServices.bookingId, source.id));
    for (const r of rows) counts.set(r.serviceId, (counts.get(r.serviceId) ?? 0) + 1);
  }

  if (source.kind === "package_session") {
    const sess = await db.query.clientPackageSessions.findFirst({
      where: eq(clientPackageSessions.id, source.id),
      with: {
        packageItem: { columns: { serviceId: true } },
        clientPackage: { columns: { tenantId: true } },
      },
    });
    if (!sess || sess.clientPackage?.tenantId !== member.tenantId) {
      return { error: "Sesión no encontrada" };
    }
    if (sess.packageItem?.serviceId) counts.set(sess.packageItem.serviceId, 1);
  }

  if (source.kind === "order") {
    const order = await db.query.orders.findFirst({
      where: and(eq(orders.id, source.id), eq(orders.tenantId, member.tenantId)),
      columns: { id: true },
    });
    if (!order) return { error: "Orden no encontrada" };

    const rows = await db
      .select({ itemId: orderItems.itemId, qty: orderItems.qty })
      .from(orderItems)
      .where(
        and(
          eq(orderItems.orderId, source.id),
          eq(orderItems.itemType, "service"),
          // Los servicios ligados a una cita se descuentan al completar la cita.
          isNull(orderItems.bookingId),
        ),
      );
    for (const r of rows) {
      if (!r.itemId) continue;
      counts.set(r.itemId, (counts.get(r.itemId) ?? 0) + (r.qty || 1));
    }
  }

  const [suggested, catalog] = await Promise.all([
    previewSuppliesForServices(member.tenantId, counts),
    listActiveSupplies(member.tenantId),
  ]);

  return { suggested, catalog };
}
