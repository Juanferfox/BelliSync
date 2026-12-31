import "server-only";
import {
  db,
  bookings,
  bookingServices,
  serviceSupplies,
  supplies,
  supplyMovements,
  memberships,
  users,
  tenants,
  clientPackageSessions,
  clientPackages,
  packageItems,
} from "@vitalsync/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { sendLowStockEmail } from "@vitalsync/notifications";
import { resolveConsumptionTotals, type SupplyOverride } from "@/lib/supplies-rules";
import { lineCostCents, unitCostCents } from "@/lib/supplies-format";

export type { SupplyOverride, RecipeLine } from "@/lib/supplies-rules";
export { resolveConsumptionTotals } from "@/lib/supplies-rules";

export type SupplyPreviewLine = {
  supplyId: string;
  name: string;
  unit: string;
  /** Cantidad sugerida por la receta, en unidad base. */
  qty: number;
  containerSize: number | null;
  containerLabel: string | null;
  stockQty: number;
};

/**
 * Insumos que la receta descontaría para un conjunto de servicios, sin tocar
 * nada. Alimenta el diálogo de ajuste: se muestra como sugerencia y el usuario
 * corrige antes de confirmar.
 */
export async function previewSuppliesForServices(
  tenantId: string,
  serviceCounts: Map<string, number>,
): Promise<SupplyPreviewLine[]> {
  const serviceIds = [...serviceCounts.keys()].filter((id) => (serviceCounts.get(id) ?? 0) > 0);
  if (serviceIds.length === 0) return [];

  const recipes = await db
    .select({
      supplyId: serviceSupplies.supplyId,
      serviceId: serviceSupplies.serviceId,
      qtyPerService: serviceSupplies.qtyPerService,
      name: supplies.name,
      unit: supplies.unit,
      containerSize: supplies.containerSize,
      containerLabel: supplies.containerLabel,
      stockQty: supplies.stockQty,
    })
    .from(serviceSupplies)
    .innerJoin(supplies, eq(serviceSupplies.supplyId, supplies.id))
    .where(
      and(
        eq(serviceSupplies.tenantId, tenantId),
        inArray(serviceSupplies.serviceId, serviceIds),
      ),
    );

  const acc = new Map<string, SupplyPreviewLine>();
  for (const r of recipes) {
    const qty = Number(r.qtyPerService) * (serviceCounts.get(r.serviceId) ?? 0);
    if (qty <= 0) continue;
    const prev = acc.get(r.supplyId);
    if (prev) prev.qty += qty;
    else
      acc.set(r.supplyId, {
        supplyId: r.supplyId,
        name: r.name,
        unit: r.unit,
        qty,
        containerSize: r.containerSize ? Number(r.containerSize) : null,
        containerLabel: r.containerLabel,
        stockQty: Number(r.stockQty),
      });
  }
  return [...acc.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Catálogo de insumos activos, para agregar uno que no está en la receta. */
export async function listActiveSupplies(tenantId: string): Promise<SupplyPreviewLine[]> {
  const rows = await db
    .select()
    .from(supplies)
    .where(and(eq(supplies.tenantId, tenantId), eq(supplies.isActive, true)));

  return rows
    .map((s) => ({
      supplyId: s.id,
      name: s.name,
      unit: s.unit,
      qty: 0,
      containerSize: s.containerSize ? Number(s.containerSize) : null,
      containerLabel: s.containerLabel,
      stockQty: Number(s.stockQty),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Consumo automático de insumos al COMPLETAR una cita.
 *
 * - Idempotente: si la cita ya tiene movimientos de consumo, no descuenta de
 *   nuevo (protege contra dobles cambios de estado).
 * - El stock puede quedar negativo a propósito: el kardex no miente — si se
 *   consumió más de lo registrado, el dueño lo ve y corrige con un ajuste.
 * - Si un insumo cruza su mínimo, se avisa por email al dueño (una sola vez
 *   por cruce: lowStockNotifiedAt se rearma cuando el stock se repone).
 * - NUNCA lanza: los callers la invocan fire-and-forget.
 */
export async function consumeSuppliesForBooking(
  bookingId: string,
  overrides?: SupplyOverride[] | null,
): Promise<void> {
  try {
    const booking = await db.query.bookings.findFirst({
      where: eq(bookings.id, bookingId),
      columns: { id: true, tenantId: true, clientId: true },
    });
    if (!booking) return;

    const [packageSession] = await db.select({ id: clientPackageSessions.id, serviceId: packageItems.serviceId })
      .from(clientPackageSessions)
      .innerJoin(clientPackages, eq(clientPackages.id, clientPackageSessions.clientPackageId))
      .innerJoin(packageItems, eq(packageItems.id, clientPackageSessions.packageItemId))
      .where(and(eq(clientPackageSessions.bookingId, bookingId), eq(clientPackages.tenantId, booking.tenantId)));
    if (packageSession) {
      await consumeSuppliesForPackageSession({ tenantId: booking.tenantId, sessionId: packageSession.id,
        serviceId: packageSession.serviceId, clientId: booking.clientId, overrides });
      return;
    }

    // Idempotencia: ¿ya se descontó esta cita?
    const existing = await db.query.supplyMovements.findFirst({
      where: and(
        eq(supplyMovements.bookingId, bookingId),
        eq(supplyMovements.type, "consumption"),
      ),
      columns: { id: true },
    });
    if (existing) return;

    // Servicios de la cita (cada fila = una prestación).
    const svcRows = await db
      .select({ serviceId: bookingServices.serviceId })
      .from(bookingServices)
      .where(eq(bookingServices.bookingId, bookingId));
    if (svcRows.length === 0 && !overrides) return;

    const serviceCount = new Map<string, number>();
    for (const r of svcRows) {
      serviceCount.set(r.serviceId, (serviceCount.get(r.serviceId) ?? 0) + 1);
    }

    await consumeSuppliesForServices(booking.tenantId, serviceCount, {
      bookingId,
      clientId: booking.clientId,
      refType: "booking",
      refId: bookingId,
      note: overrides
        ? "Consumo ajustado al completar la cita"
        : "Consumo automático por cita completada",
      overrides,
    });
  } catch (err) {
    console.error("[supplies] consumeSuppliesForBooking failed:", err);
  }
}

/**
 * Núcleo reutilizable: descuenta del stock los insumos recetados para un
 * conjunto de servicios (serviceId → veces prestado). Lo usan la cita, la
 * venta POS de servicio y el cierre de sesión de paquete.
 *
 * - NUNCA lanza (fire-and-forget en todos los callers).
 * - El stock puede quedar negativo a propósito (el kardex no miente).
 * - Si no hay recetas, no hace nada.
 * - Registra cada salida en el kardex con su trazabilidad (servicio/cliente/ref).
 */
export async function consumeSuppliesForServices(
  tenantId: string,
  serviceCounts: Map<string, number>,
  opts: {
    bookingId?: string | null;
    clientId?: string | null;
    refType?: string;
    refId?: string | null;
    note?: string;
    /**
     * Cantidades reales usadas, capturadas al momento de prestar el servicio.
     * Cuando viene, REEMPLAZA por completo el cálculo por receta: una clienta
     * puede gastar más crema que otra y el kardex debe reflejar lo que de
     * verdad se usó. Sin overrides, el comportamiento es el de siempre.
     */
    overrides?: SupplyOverride[] | null;
  } = {},
): Promise<void> {
  try {
    const serviceIds = [...serviceCounts.keys()].filter((id) => (serviceCounts.get(id) ?? 0) > 0);
    const hasOverrides = Array.isArray(opts.overrides);
    if (serviceIds.length === 0 && !hasOverrides) return;

    // Con overrides no hace falta consultar la receta: la reemplazan entera.
    const recipes = hasOverrides
      ? []
      : await db
          .select()
          .from(serviceSupplies)
          .where(
            and(
              eq(serviceSupplies.tenantId, tenantId),
              inArray(serviceSupplies.serviceId, serviceIds),
            ),
          );

    const { totals, originService } = resolveConsumptionTotals(
      recipes,
      serviceCounts,
      opts.overrides,
    );
    // Sin nada que descontar no hay movimiento. Confirmar la lista vacía es
    // válido: significa "esta vez no gasté insumos".
    if (totals.size === 0) return;

    // Costo vigente de los insumos afectados: se congela en el movimiento.
    const costRows = await db
      .select({
        id: supplies.id,
        costCents: supplies.costCents,
        containerSize: supplies.containerSize,
      })
      .from(supplies)
      .where(
        and(eq(supplies.tenantId, tenantId), inArray(supplies.id, [...totals.keys()])),
      );
    const unitCostById = new Map(
      costRows.map((r) => [
        r.id,
        unitCostCents(r.costCents, r.containerSize ? Number(r.containerSize) : null),
      ]),
    );

    for (const [supplyId, qty] of totals) {
      if (qty <= 0) continue;
      const unitCost = unitCostById.get(supplyId) ?? null;
      await db
        .update(supplies)
        .set({ stockQty: sql`${supplies.stockQty} - ${String(qty)}` })
        .where(and(eq(supplies.id, supplyId), eq(supplies.tenantId, tenantId)));
      await db.insert(supplyMovements).values({
        tenantId,
        supplyId,
        type: "consumption",
        delta: String(-qty),
        unitCostCents: unitCost != null ? String(unitCost) : null,
        totalCostCents: lineCostCents(qty, unitCost),
        bookingId: opts.bookingId ?? null,
        serviceId: originService.get(supplyId) ?? null,
        clientId: opts.clientId ?? null,
        refType: opts.refType ?? null,
        refId: opts.refId ?? null,
        note: opts.note ?? "Consumo automático",
      });
    }

    await notifyLowStock(tenantId, [...totals.keys()]);
  } catch (err) {
    console.error("[supplies] consumeSuppliesForServices failed:", err);
  }
}

/**
 * Consume la receta de un servicio para una sesión de paquete completada.
 * Idempotente por (refType='client_package_session', refId=sessionId).
 */
export async function consumeSuppliesForPackageSession(input: {
  tenantId: string;
  sessionId: string;
  serviceId: string | null;
  clientId: string | null;
  overrides?: SupplyOverride[] | null;
}): Promise<void> {
  try {
    if (!input.serviceId && !input.overrides) return;

    const existing = await db.query.supplyMovements.findFirst({
      where: and(
        eq(supplyMovements.refType, "client_package_session"),
        eq(supplyMovements.refId, input.sessionId),
        eq(supplyMovements.type, "consumption"),
      ),
      columns: { id: true },
    });
    if (existing) return;

    await consumeSuppliesForServices(
      input.tenantId,
      input.serviceId ? new Map([[input.serviceId, 1]]) : new Map(),
      {
        clientId: input.clientId,
        refType: "client_package_session",
        refId: input.sessionId,
        note: input.overrides
          ? "Consumo ajustado al cerrar sesión de paquete"
          : "Consumo por sesión de paquete completada",
        overrides: input.overrides,
      },
    );
  } catch (err) {
    console.error("[supplies] consumeSuppliesForPackageSession failed:", err);
  }
}

const fmt = (n: number) =>
  n.toLocaleString("es-CO", { maximumFractionDigits: 2 });

function qtyLabel(
  qty: number,
  unit: string,
  containerSize: number | null,
  containerLabel: string | null,
): string {
  const u = unit === "unidad" ? "und" : unit;
  const base = `${fmt(qty)} ${u}`;
  if (containerSize && containerSize > 0) {
    return `${base} (${fmt(qty / containerSize)} ${containerLabel || "envases"})`;
  }
  return base;
}

/** Email del dueño del tenant (membership role=owner). */
async function getOwnerEmail(tenantId: string): Promise<string | null> {
  const row = await db
    .select({ email: users.email })
    .from(memberships)
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.role, "owner")))
    .limit(1);
  return row[0]?.email ?? null;
}

/** Revisa los insumos afectados y envía la alerta a quien corresponda. */
export async function notifyLowStock(tenantId: string, supplyIds: string[]): Promise<void> {
  if (supplyIds.length === 0) return;

  const rows = await db
    .select()
    .from(supplies)
    .where(and(eq(supplies.tenantId, tenantId), inArray(supplies.id, supplyIds)));

  const toNotify = rows.filter(
    (s) =>
      s.isActive &&
      Number(s.minStock) > 0 &&
      Number(s.stockQty) <= Number(s.minStock) &&
      !s.lowStockNotifiedAt,
  );
  if (toNotify.length === 0) return;

  const [ownerEmail, tenant] = await Promise.all([
    getOwnerEmail(tenantId),
    db.query.tenants.findFirst({
      where: eq(tenants.id, tenantId),
      columns: { name: true },
    }),
  ]);
  if (!ownerEmail) return;

  for (const s of toNotify) {
    const containerSize = s.containerSize ? Number(s.containerSize) : null;
    const result = await sendLowStockEmail(tenantId, ownerEmail, {
      businessName: tenant?.name ?? "BelliSync",
      supplyName: s.name,
      stockLabel: qtyLabel(Number(s.stockQty), s.unit, containerSize, s.containerLabel),
      minLabel: qtyLabel(Number(s.minStock), s.unit, containerSize, s.containerLabel),
    });

    if (!("error" in result)) {
      await db
        .update(supplies)
        .set({ lowStockNotifiedAt: new Date() })
        .where(and(eq(supplies.id, s.id), eq(supplies.tenantId, tenantId)));
    }
  }
}
