"use server";

import { revalidatePath } from "next/cache";
import { db, orders, orderItems, payments, products, services, clients, stockMovements, supplyMovements, bookingServices, bookings, locations } from "@vitalsync/db";
import { and, eq, gte, sql, inArray, isNull } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { sendReceiptEmail, type ReceiptItem } from "@vitalsync/notifications";
import { consumeSuppliesForServices } from "@/lib/supplies-consumption";
import { buildReceiptData } from "@/lib/receipt-data";

/**
 * Descuenta los insumos recetados de los servicios vendidos directamente en una
 * orden (ítems de tipo "service" SIN cita asociada). Los ítems ligados a una
 * cita se descuentan al completar la cita. Idempotente por (refType='order').
 */
async function consumeOrderServiceSupplies(
  orderId: string,
  tenantId: string,
  overrides?: { supplyId: string; qty: number }[] | null,
): Promise<void> {
  const already = await db.query.supplyMovements.findFirst({
    where: and(
      eq(supplyMovements.refType, "order"),
      eq(supplyMovements.refId, orderId),
      eq(supplyMovements.type, "consumption"),
    ),
    columns: { id: true },
  });
  if (already) return;

  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
    columns: { clientId: true },
  });

  const rows = await db
    .select({ itemId: orderItems.itemId, qty: orderItems.qty })
    .from(orderItems)
    .where(
      and(
        eq(orderItems.orderId, orderId),
        eq(orderItems.itemType, "service"),
        isNull(orderItems.bookingId),
      ),
    );
  if (rows.length === 0) return;

  const counts = new Map<string, number>();
  for (const r of rows) {
    if (!r.itemId) continue;
    counts.set(r.itemId, (counts.get(r.itemId) ?? 0) + (r.qty || 1));
  }

  await consumeSuppliesForServices(tenantId, counts, {
    clientId: order?.clientId ?? null,
    refType: "order",
    refId: orderId,
    note: overrides
      ? "Consumo ajustado en venta de servicio (POS)"
      : "Consumo por venta de servicio (POS)",
    overrides,
  });
}

export async function createOrder(
  formData: FormData,
): Promise<{ id: string; status: string } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  const locationId = formData.get("locationId") as string;
  if (!locationId) return { error: "Location required" };

  const [order] = await db
    .insert(orders)
    .values({ tenantId: ctx.tenantId, locationId, createdBy: null })
    .returning({ id: orders.id, status: orders.status });

  revalidatePath("/pos");
  return order!;
}

export async function addServiceItem(
  orderId: string,
  bookingId: string,
  staffId: string,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  try {
    await db.transaction(async (tx) => {
      // Guard: order must belong to this tenant and be open
      // Serializa las adiciones: la suma debe incluir los ítems ya confirmados.
      const [order] = await tx
        .select({ id: orders.id, status: orders.status })
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.tenantId, ctx.tenantId)))
        .for("update");
      if (!order) throw new Error("Order not found");
      if (order.status !== "open") throw new Error("Order is not open");

      const [svc] = await tx
        .select({ serviceId: bookingServices.serviceId, priceCents: bookingServices.priceCents })
        .from(bookingServices)
        .innerJoin(bookings, eq(bookings.id, bookingServices.bookingId))
        .where(
          and(
            eq(bookingServices.bookingId, bookingId),
            eq(bookings.tenantId, ctx.tenantId),
          ),
        );

      if (!svc) throw new Error("Booking service not found");

      await tx.insert(orderItems).values({
        orderId,
        itemType: "service",
        itemId: svc.serviceId,
        qty: 1,
        unitPriceCents: svc.priceCents,
        totalCents: svc.priceCents,
        bookingId,
        staffId,
      });

      // Recalculate order totals atomically
      await tx.execute(
        sql`UPDATE orders SET
              subtotal_cents = (SELECT COALESCE(SUM(total_cents), 0) FROM order_items WHERE order_id = ${orderId}::uuid),
              total_cents    = (SELECT COALESCE(SUM(total_cents), 0) FROM order_items WHERE order_id = ${orderId}::uuid)
            WHERE id = ${orderId}::uuid`,
      );
    });

    revalidatePath("/pos");
    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return { error: msg };
  }
}

export async function addProductItem(
  orderId: string,
  productId: string,
  qty: number,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  if (!Number.isInteger(qty) || qty <= 0) return { error: "Cantidad inválida" };

  try {
    await db.transaction(async (tx) => {
      // Guard: order must belong to this tenant and be open
      // Serializa las adiciones: la suma debe incluir los ítems ya confirmados.
      const [order] = await tx
        .select({ id: orders.id, status: orders.status })
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.tenantId, ctx.tenantId)))
        .for("update");
      if (!order) throw new Error("Order not found");
      if (order.status !== "open") throw new Error("Order is not open");

      // Product must belong to this tenant
      const prod = await tx.query.products.findFirst({
        where: and(eq(products.id, productId), eq(products.tenantId, ctx.tenantId)),
      });
      if (!prod) throw new Error("Product not found");
      if (prod.stockQty < qty) throw new Error(`Insufficient stock: ${prod.stockQty} available`);

      // ¿Ya existe ese producto en la orden? → actualizar qty + total (en vez
      // de insertar otra fila); así la tabla no se llena de líneas duplicadas.
      const existing = await tx.query.orderItems.findFirst({
        where: and(
          eq(orderItems.orderId, orderId),
          eq(orderItems.itemType, "product"),
          eq(orderItems.itemId, productId),
        ),
      });

      if (existing) {
        const newQty = existing.qty + qty;
        const newTotal = prod.priceCents * newQty;
        await tx
          .update(orderItems)
          .set({ qty: newQty, unitPriceCents: prod.priceCents, totalCents: newTotal })
          .where(eq(orderItems.id, existing.id));
      } else {
        await tx.insert(orderItems).values({
          orderId,
          itemType: "product",
          itemId: productId,
          qty,
          unitPriceCents: prod.priceCents,
          totalCents: prod.priceCents * qty,
        });
      }

      // Atomic decrement — no read-then-write race condition
      const [stockUpdated] = await tx
        .update(products)
        .set({ stockQty: sql`stock_qty - ${qty}` })
        .where(and(eq(products.id, productId), eq(products.tenantId, ctx.tenantId), gte(products.stockQty, qty)))
        .returning({ id: products.id });
      if (!stockUpdated) throw new Error("Stock insuficiente al registrar la venta");

      await tx.insert(stockMovements).values({
        tenantId: ctx.tenantId,
        productId,
        qtyDelta: -qty,
        reason: "sale",
        refType: "order",
        refId: orderId,
        createdBy: ctx.userId,
      });

      // Recalculate order totals atomically
      await tx.execute(
        sql`UPDATE orders SET
              subtotal_cents = (SELECT COALESCE(SUM(total_cents), 0) FROM order_items WHERE order_id = ${orderId}::uuid),
              total_cents    = (SELECT COALESCE(SUM(total_cents), 0) FROM order_items WHERE order_id = ${orderId}::uuid)
            WHERE id = ${orderId}::uuid`,
      );
    });

    revalidatePath("/pos");
    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return { error: msg };
  }
}

/**
 * Vende un servicio directamente desde el POS (sin cita). Usa el precio del
 * servicio. Los servicios no tienen stock; si ya está en la orden, incrementa
 * la cantidad en vez de duplicar la línea.
 */
export async function addServiceSaleItem(
  orderId: string,
  serviceId: string,
  qty = 1,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  if (!Number.isInteger(qty) || qty <= 0) return { error: "Cantidad inválida" };

  try {
    await db.transaction(async (tx) => {
      // Guard: order must belong to this tenant and be open
      // Serializa las adiciones: la suma debe incluir los ítems ya confirmados.
      const [order] = await tx
        .select({ id: orders.id, status: orders.status })
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.tenantId, ctx.tenantId)))
        .for("update");
      if (!order) throw new Error("Order not found");
      if (order.status !== "open") throw new Error("Order is not open");

      // Service must belong to this tenant
      const svc = await tx.query.services.findFirst({
        where: and(eq(services.id, serviceId), eq(services.tenantId, ctx.tenantId)),
        columns: { id: true, priceCents: true },
      });
      if (!svc) throw new Error("Service not found");

      // ¿Ya existe ese servicio en la orden? → actualizar qty + total.
      const existing = await tx.query.orderItems.findFirst({
        where: and(
          eq(orderItems.orderId, orderId),
          eq(orderItems.itemType, "service"),
          eq(orderItems.itemId, serviceId),
        ),
      });

      if (existing) {
        const newQty = existing.qty + qty;
        await tx
          .update(orderItems)
          .set({
            qty: newQty,
            unitPriceCents: svc.priceCents,
            totalCents: svc.priceCents * newQty,
          })
          .where(eq(orderItems.id, existing.id));
      } else {
        await tx.insert(orderItems).values({
          orderId,
          itemType: "service",
          itemId: serviceId,
          qty,
          unitPriceCents: svc.priceCents,
          totalCents: svc.priceCents * qty,
        });
      }

      // Recalculate order totals atomically
      await tx.execute(
        sql`UPDATE orders SET
              subtotal_cents = (SELECT COALESCE(SUM(total_cents), 0) FROM order_items WHERE order_id = ${orderId}::uuid),
              total_cents    = (SELECT COALESCE(SUM(total_cents), 0) FROM order_items WHERE order_id = ${orderId}::uuid)
            WHERE id = ${orderId}::uuid`,
      );
    });

    revalidatePath("/pos");
    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return { error: msg };
  }
}

/**
 * Venta personalizada: agrega un ítem con precio manual a la orden. Puede
 * asociarse opcionalmente a un servicio o producto del catálogo (para que
 * herede su nombre y, en servicios, dispare el consumo de insumos al cerrar /
 * en productos, descuente stock), o ser un concepto libre sin catálogo.
 */
export async function addCustomSaleItem(
  orderId: string,
  input: {
    linkType: "service" | "product" | "none";
    linkId?: string | null;
    name: string;
    unitPriceCents: number;
    qty: number;
  },
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  const qty = Math.trunc(input.qty);
  const unitPriceCents = Math.trunc(input.unitPriceCents);
  if (!Number.isInteger(qty) || qty <= 0) return { error: "Cantidad inválida" };
  if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0) return { error: "Precio inválido" };
  const name = (input.name ?? "").trim();
  if (input.linkType === "none" && !name) return { error: "Ingresa un concepto para la venta" };

  try {
    await db.transaction(async (tx) => {
      // Serializa las adiciones: la suma debe incluir los ítems ya confirmados.
      const [order] = await tx
        .select({ id: orders.id, status: orders.status })
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.tenantId, ctx.tenantId)))
        .for("update");
      if (!order) throw new Error("Order not found");
      if (order.status !== "open") throw new Error("Order is not open");

      if (input.linkType === "service") {
        if (!input.linkId) throw new Error("Servicio no especificado");
        const svc = await tx.query.services.findFirst({
          where: and(eq(services.id, input.linkId), eq(services.tenantId, ctx.tenantId)),
          columns: { id: true },
        });
        if (!svc) throw new Error("Service not found");
        await tx.insert(orderItems).values({
          orderId,
          itemType: "service",
          itemId: svc.id,
          qty,
          unitPriceCents,
          totalCents: unitPriceCents * qty,
        });
      } else if (input.linkType === "product") {
        if (!input.linkId) throw new Error("Producto no especificado");
        const prod = await tx.query.products.findFirst({
          where: and(eq(products.id, input.linkId), eq(products.tenantId, ctx.tenantId)),
          columns: { id: true, stockQty: true },
        });
        if (!prod) throw new Error("Product not found");
        if (prod.stockQty < qty) throw new Error(`Insufficient stock: ${prod.stockQty} available`);
        await tx.insert(orderItems).values({
          orderId,
          itemType: "product",
          itemId: prod.id,
          qty,
          unitPriceCents,
          totalCents: unitPriceCents * qty,
        });
        const [stockUpdated] = await tx
          .update(products)
          .set({ stockQty: sql`stock_qty - ${qty}` })
          .where(and(eq(products.id, prod.id), eq(products.tenantId, ctx.tenantId), gte(products.stockQty, qty)))
          .returning({ id: products.id });
        if (!stockUpdated) throw new Error("Stock insuficiente al registrar la venta");
        await tx.insert(stockMovements).values({
          tenantId: ctx.tenantId,
          productId: prod.id,
          qtyDelta: -qty,
          reason: "sale",
          refType: "order",
          refId: orderId,
          createdBy: ctx.userId,
        });
      } else {
        // Concepto libre, sin catálogo.
        await tx.insert(orderItems).values({
          orderId,
          itemType: "custom",
          itemId: null,
          description: name,
          qty,
          unitPriceCents,
          totalCents: unitPriceCents * qty,
        });
      }

      await tx.execute(
        sql`UPDATE orders SET
              subtotal_cents = (SELECT COALESCE(SUM(total_cents), 0) FROM order_items WHERE order_id = ${orderId}::uuid),
              total_cents    = (SELECT COALESCE(SUM(total_cents), 0) FROM order_items WHERE order_id = ${orderId}::uuid)
            WHERE id = ${orderId}::uuid`,
      );
    });

    revalidatePath("/pos");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unknown error" };
  }
}

const VALID_METHODS = ["cash", "transfer", "card"] as const;
type PaymentMethod = (typeof VALID_METHODS)[number];

export async function recordPayment(
  orderId: string,
  method: PaymentMethod,
  amountCents: number,
  reference?: string,
  /** Cantidades reales de insumo usadas en los servicios de esta venta. Sin
   *  esto se aplica la receta de cada servicio, como antes. */
  supplyOverrides?: { supplyId: string; qty: number }[] | null,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  if (!VALID_METHODS.includes(method)) return { error: "Método de pago inválido" };
  if (!Number.isInteger(amountCents) || amountCents <= 0) return { error: "Monto inválido" };

  try {
    await db.transaction(async (tx) => {
      const order = await tx.query.orders.findFirst({
        where: and(eq(orders.id, orderId), eq(orders.tenantId, ctx.tenantId)),
        columns: { id: true, status: true, totalCents: true },
      });
      if (!order) throw new Error("Orden no encontrada");
      if (order.status !== "open") throw new Error("La orden ya fue cerrada");

      await tx.insert(payments).values({
        orderId,
        gateway: method,
        amountCents,
        status: "completed",
        paidAt: new Date(),
        metadata: reference ? { reference } : null,
      });

      await tx
        .update(orders)
        .set({ status: "closed", closedAt: new Date() })
        .where(and(eq(orders.id, orderId), eq(orders.tenantId, ctx.tenantId)));
    });

    // Consumo de insumos por servicios vendidos directo (sin cita). Los ítems
    // ligados a una cita (bookingId) se descuentan al completar la cita, así
    // que aquí los excluimos para no doble-contar. Fire-and-forget, idempotente.
    consumeOrderServiceSupplies(orderId, ctx.tenantId, supplyOverrides ?? null).catch((err) =>
      console.error("[supplies] order consume failed:", err),
    );

    // No revalidamos aquí: el panel de pago muestra el estado de éxito + botón
    // de enviar recibo. El cliente refresca con "Nueva venta".
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unknown error" };
  }
}

/**
 * Envía por email un recibo de pago (comprobante de cortesía) al cliente de la
 * orden. Manual: lo dispara el cajero tras cobrar. Requiere que la orden tenga
 * un cliente con email.
 */
export async function sendPaymentReceipt(
  orderId: string,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  const data = await buildReceiptData(orderId, ctx.tenantId);
  if (!data) return { error: "Orden no encontrada" };
  if (!data.clientName) {
    return { error: "Asigna un cliente a la orden antes de enviar el recibo." };
  }
  if (!data.clientEmail) {
    return { error: "El cliente no tiene email registrado." };
  }

  return sendReceiptEmail(ctx.tenantId, data.clientEmail, {
    businessName: data.businessName,
    clientName: data.clientName,
    folio: data.folio,
    date: data.date,
    items: data.items satisfies ReceiptItem[],
    totalCents: data.totalCents,
    method: data.method,
  });
}

/**
 * Elimina un ítem de la orden abierta. Si era un producto, devuelve el stock
 * y registra un movimiento `return`. Recalcula los totales atómicamente.
 */
export async function removeOrderItem(
  orderItemId: string,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  try {
    await db.transaction(async (tx) => {
      // Carga el item con su orden, verificando tenant + orden abierta.
      const item = await tx.query.orderItems.findFirst({
        where: eq(orderItems.id, orderItemId),
        with: {
          order: { columns: { id: true, tenantId: true, status: true } },
        },
      });
      if (!item || !item.order) throw new Error("Item no encontrado");
      if (item.order.tenantId !== ctx.tenantId) throw new Error("Forbidden");
      if (item.order.status !== "open")
        throw new Error("La orden ya no está abierta");

      // Si es producto, devolver stock.
      if (item.itemType === "product") {
        await tx
          .update(products)
          .set({ stockQty: sql`stock_qty + ${item.qty}` })
          .where(
            and(eq(products.id, item.itemId!), eq(products.tenantId, ctx.tenantId)),
          );
        await tx.insert(stockMovements).values({
          tenantId: ctx.tenantId,
          productId: item.itemId!,
          qtyDelta: item.qty,
          reason: "return",
          refType: "order",
          refId: item.order.id,
          createdBy: ctx.userId,
        });
      }

      // Borrar la fila.
      await tx.delete(orderItems).where(eq(orderItems.id, orderItemId));

      // Recalcular totales.
      const orderId = item.order.id;
      await tx.execute(
        sql`UPDATE orders SET
              subtotal_cents = (SELECT COALESCE(SUM(total_cents), 0) FROM order_items WHERE order_id = ${orderId}::uuid),
              total_cents    = (SELECT COALESCE(SUM(total_cents), 0) FROM order_items WHERE order_id = ${orderId}::uuid)
            WHERE id = ${orderId}::uuid`,
      );
    });

    revalidatePath("/pos");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unknown error" };
  }
}

export async function updateOrderItemQty(
  orderItemId: string,
  newQty: number,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  if (!Number.isInteger(newQty) || newQty < 0) return { error: "Cantidad inválida" };

  try {
    await db.transaction(async (tx) => {
      const item = await tx.query.orderItems.findFirst({
        where: eq(orderItems.id, orderItemId),
        with: { order: { columns: { id: true, tenantId: true, status: true } } },
      });
      if (!item || !item.order) throw new Error("Item no encontrado");
      if (item.order.tenantId !== ctx.tenantId) throw new Error("Forbidden");
      if (item.order.status !== "open") throw new Error("La orden ya no está abierta");

      const orderId = item.order.id;

      if (newQty === 0) {
        // Remove entirely, return all stock
        if (item.itemType === "product") {
          await tx.update(products)
            .set({ stockQty: sql`stock_qty + ${item.qty}` })
            .where(and(eq(products.id, item.itemId!), eq(products.tenantId, ctx.tenantId)));
          await tx.insert(stockMovements).values({
            tenantId: ctx.tenantId, productId: item.itemId!,
            qtyDelta: item.qty, reason: "return", refType: "order", refId: orderId, createdBy: ctx.userId,
          });
        }
        await tx.delete(orderItems).where(eq(orderItems.id, orderItemId));
      } else {
        const delta = newQty - item.qty;
        if (item.itemType === "product" && delta !== 0) {
          if (delta > 0) {
            const prod = await tx.query.products.findFirst({
              where: and(eq(products.id, item.itemId!), eq(products.tenantId, ctx.tenantId)),
              columns: { stockQty: true },
            });
            if (!prod || prod.stockQty < delta)
              throw new Error(`Stock insuficiente: solo ${prod?.stockQty ?? 0} disponibles`);
            const [stockUpdated] = await tx.update(products)
              .set({ stockQty: sql`stock_qty - ${delta}` })
              .where(and(eq(products.id, item.itemId!), eq(products.tenantId, ctx.tenantId), gte(products.stockQty, delta)))
              .returning({ id: products.id });
            if (!stockUpdated) throw new Error("Stock insuficiente al actualizar la venta");
            await tx.insert(stockMovements).values({
              tenantId: ctx.tenantId, productId: item.itemId!,
              qtyDelta: -delta, reason: "sale", refType: "order", refId: orderId, createdBy: ctx.userId,
            });
          } else {
            const returnQty = -delta;
            await tx.update(products)
              .set({ stockQty: sql`stock_qty + ${returnQty}` })
              .where(and(eq(products.id, item.itemId!), eq(products.tenantId, ctx.tenantId)));
            await tx.insert(stockMovements).values({
              tenantId: ctx.tenantId, productId: item.itemId!,
              qtyDelta: returnQty, reason: "return", refType: "order", refId: orderId, createdBy: ctx.userId,
            });
          }
        }
        await tx.update(orderItems)
          .set({ qty: newQty, totalCents: item.unitPriceCents * newQty })
          .where(eq(orderItems.id, orderItemId));
      }

      await tx.execute(
        sql`UPDATE orders SET
              subtotal_cents = (SELECT COALESCE(SUM(total_cents), 0) FROM order_items WHERE order_id = ${orderId}::uuid),
              total_cents    = (SELECT COALESCE(SUM(total_cents), 0) FROM order_items WHERE order_id = ${orderId}::uuid)
            WHERE id = ${orderId}::uuid`,
      );
    });

    revalidatePath("/pos");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unknown error" };
  }
}

export async function assignClientToOrder(
  orderId: string,
  clientId: string | null,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;

  try {
    if (clientId) {
      const client = await db.query.clients.findFirst({
        where: and(eq(clients.id, clientId), eq(clients.tenantId, ctx.tenantId)),
        columns: { id: true },
      });
      if (!client) return { error: "Cliente no encontrado" };
    }

    const order = await db.query.orders.findFirst({
      where: and(eq(orders.id, orderId), eq(orders.tenantId, ctx.tenantId)),
      columns: { id: true, status: true },
    });
    if (!order) return { error: "Orden no encontrada" };
    if (order.status !== "open") return { error: "La orden ya está cerrada" };

    await db
      .update(orders)
      .set({ clientId })
      .where(and(eq(orders.id, orderId), eq(orders.tenantId, ctx.tenantId)));

    revalidatePath("/pos");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unknown error" };
  }
}

// ───────────────────────────────────────────────────────────────────────────
// Edición / eliminación de ventas cerradas + registro de ventas pasadas.
// Pensado para corregir errores y cargar el histórico del año.
// ───────────────────────────────────────────────────────────────────────────

/**
 * Convierte un YYYY-MM-DD en un instante a mediodía UTC, para que la venta
 * caiga dentro del día elegido en el cierre de caja (que usa límites UTC).
 */
function ymdToNoonUtc(ymd: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const d = new Date(`${ymd}T12:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Elimina una venta cerrada de forma permanente (corrección de errores).
 * Devuelve al inventario el stock de los productos vendidos y registra el
 * movimiento de devolución antes de borrar la orden (los ítems y pagos se
 * eliminan en cascada).
 */
export async function deleteOrder(
  orderId: string,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  try {
    await db.transaction(async (tx) => {
      const order = await tx.query.orders.findFirst({
        where: and(eq(orders.id, orderId), eq(orders.tenantId, ctx.tenantId)),
        columns: { id: true },
      });
      if (!order) throw new Error("Venta no encontrada");

      // Restaurar stock SOLO de lo que esta orden realmente descontó. Nos
      // basamos en los movimientos de venta de la orden (reason "sale"), no en
      // los order_items: las ventas pasadas (createBackdatedSale) no descuentan
      // inventario, así que no deben devolverlo al borrarse (evita inflar stock).
      const deducted = await tx
        .select({
          productId: stockMovements.productId,
          totalDelta: sql<number>`sum(${stockMovements.qtyDelta})`,
        })
        .from(stockMovements)
        .where(
          and(
            eq(stockMovements.tenantId, ctx.tenantId),
            eq(stockMovements.refType, "order"),
            eq(stockMovements.refId, orderId),
            eq(stockMovements.reason, "sale"),
          ),
        )
        .groupBy(stockMovements.productId);

      for (const d of deducted) {
        if (!d.productId) continue;
        const restoreQty = -Number(d.totalDelta); // delta de venta es negativo
        if (restoreQty <= 0) continue;
        await tx
          .update(products)
          .set({ stockQty: sql`stock_qty + ${restoreQty}` })
          .where(and(eq(products.id, d.productId), eq(products.tenantId, ctx.tenantId)));
        await tx.insert(stockMovements).values({
          tenantId: ctx.tenantId,
          productId: d.productId,
          qtyDelta: restoreQty,
          reason: "return",
          refType: "order",
          refId: orderId,
          createdBy: ctx.userId,
        });
      }

      // Borra la orden; order_items y payments caen en cascada (FK).
      await tx.delete(orders).where(and(eq(orders.id, orderId), eq(orders.tenantId, ctx.tenantId)));
    });

    revalidatePath("/pos/cierre");
    revalidatePath("/reports/cash");
    revalidatePath("/reports/sales");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unknown error" };
  }
}

/**
 * Edita la fecha y/o el método de pago de una venta cerrada (corrección).
 * No modifica los ítems; para eso elimina y vuelve a registrar.
 */
export async function updateOrderSale(
  orderId: string,
  dateYmd: string,
  method: PaymentMethod,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  if (!VALID_METHODS.includes(method)) return { error: "Método de pago inválido" };
  const when = ymdToNoonUtc(dateYmd);
  if (!when) return { error: "Fecha inválida" };

  try {
    await db.transaction(async (tx) => {
      const order = await tx.query.orders.findFirst({
        where: and(eq(orders.id, orderId), eq(orders.tenantId, ctx.tenantId)),
        columns: { id: true, status: true },
      });
      if (!order) throw new Error("Venta no encontrada");

      await tx
        .update(orders)
        .set({ closedAt: when, openedAt: when })
        .where(and(eq(orders.id, orderId), eq(orders.tenantId, ctx.tenantId)));

      await tx
        .update(payments)
        .set({ gateway: method, paidAt: when })
        .where(eq(payments.orderId, orderId));
    });

    revalidatePath("/pos/cierre");
    revalidatePath("/reports/cash");
    revalidatePath("/reports/sales");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unknown error" };
  }
}

export interface BackdatedSaleItem {
  kind: "service" | "product";
  id: string;
  qty: number;
}

/**
 * Registra una venta con fecha pasada (carga del histórico). Crea una orden
 * cerrada con sus ítems (precio actual del servicio/producto) y un pago.
 *
 * No afecta el inventario: son ventas históricas y el stock actual ya refleja
 * la realidad. Por eso solo deja constancia contable / de caja.
 */
export async function createBackdatedSale(input: {
  dateYmd: string;
  locationId: string;
  clientId?: string | null;
  method: PaymentMethod;
  items: BackdatedSaleItem[];
}): Promise<{ id: string } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  if (!input.locationId) return { error: "Selecciona una sede" };
  if (!VALID_METHODS.includes(input.method)) return { error: "Método de pago inválido" };
  const when = ymdToNoonUtc(input.dateYmd);
  if (!when) return { error: "Fecha inválida" };
  const items = (input.items ?? []).filter((i) => i.id && i.qty > 0);
  if (items.length === 0) return { error: "Agrega al menos un ítem" };

  try {
    const orderId = await db.transaction(async (tx) => {
      // La sede debe pertenecer al tenant.
      const loc = await tx.query.locations.findFirst({
        where: and(eq(locations.id, input.locationId), eq(locations.tenantId, ctx.tenantId)),
        columns: { id: true },
      });
      if (!loc) throw new Error("Sede no encontrada");

      // Cliente opcional debe ser del tenant.
      let clientId: string | null = null;
      if (input.clientId) {
        const c = await tx.query.clients.findFirst({
          where: and(eq(clients.id, input.clientId), eq(clients.tenantId, ctx.tenantId)),
          columns: { id: true },
        });
        if (!c) throw new Error("Cliente no encontrado");
        clientId = c.id;
      }

      // Precios actuales de servicios/productos seleccionados.
      const lineRows: {
        itemType: "service" | "product";
        itemId: string;
        qty: number;
        unitPriceCents: number;
        totalCents: number;
      }[] = [];

      for (const it of items) {
        if (it.kind === "service") {
          const s = await tx.query.services.findFirst({
            where: and(eq(services.id, it.id), eq(services.tenantId, ctx.tenantId)),
            columns: { id: true, priceCents: true },
          });
          if (!s) throw new Error("Servicio no encontrado");
          lineRows.push({
            itemType: "service",
            itemId: s.id,
            qty: it.qty,
            unitPriceCents: s.priceCents,
            totalCents: s.priceCents * it.qty,
          });
        } else {
          const p = await tx.query.products.findFirst({
            where: and(eq(products.id, it.id), eq(products.tenantId, ctx.tenantId)),
            columns: { id: true, priceCents: true },
          });
          if (!p) throw new Error("Producto no encontrado");
          lineRows.push({
            itemType: "product",
            itemId: p.id,
            qty: it.qty,
            unitPriceCents: p.priceCents,
            totalCents: p.priceCents * it.qty,
          });
        }
      }

      const totalCents = lineRows.reduce((s, r) => s + r.totalCents, 0);

      const [order] = await tx
        .insert(orders)
        .values({
          tenantId: ctx.tenantId,
          locationId: input.locationId,
          clientId,
          subtotalCents: totalCents,
          totalCents,
          status: "closed",
          openedAt: when,
          closedAt: when,
        })
        .returning({ id: orders.id });

      for (const r of lineRows) {
        await tx.insert(orderItems).values({
          orderId: order!.id,
          itemType: r.itemType,
          itemId: r.itemId,
          qty: r.qty,
          unitPriceCents: r.unitPriceCents,
          totalCents: r.totalCents,
        });
      }

      await tx.insert(payments).values({
        orderId: order!.id,
        gateway: input.method,
        amountCents: totalCents,
        status: "completed",
        paidAt: when,
      });

      return order!.id;
    });

    revalidatePath("/pos/cierre");
    revalidatePath("/reports/cash");
    revalidatePath("/reports/sales");
    return { id: orderId };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unknown error" };
  }
}
