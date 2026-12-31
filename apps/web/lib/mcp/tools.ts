import "server-only";
import { z } from "zod";
import { withTenantContext } from "@vitalsync/db";
import {
  services,
  serviceCategories,
  staff,
  staffServices,
  clients,
  bookings,
  bookingServices,
  orders,
  payments,
  products,
  clientPackages,
  servicePackages,
  locations,
  tenants,
} from "@vitalsync/db";
import { and, eq, isNull, or, ilike, gte, lt, lte, desc, inArray, sql } from "drizzle-orm";
import { checkAvailability } from "@/lib/agent/tools/check-availability";
import { DEFAULT_BUSINESS_TZ, localToUtc } from "@/lib/booking/timezone";
import { addDaysYmd, utcToLocalParts } from "@/lib/date-utils";
import { getTenantCurrency } from "@/lib/money";

/** Moneda del tenant (COP/USD) desde tenants.settings. */
async function tenantCurrency(
  tdb: Parameters<Parameters<typeof withTenantContext>[1]>[0],
  tenantId: string,
): Promise<string> {
  const t = await tdb.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    columns: { settings: true },
  });
  return getTenantCurrency(t?.settings as Record<string, unknown> | null);
}

// ── Helpers de rango de fechas (zona horaria del negocio) ──────────────────────
const YMD = /^\d{4}-\d{2}-\d{2}$/;

function todayRangeUtc(): { startUtc: Date; endUtc: Date; ymd: string } {
  const ymd = utcToLocalParts(new Date(), DEFAULT_BUSINESS_TZ).ymd;
  return {
    ymd,
    startUtc: localToUtc(ymd, "00:00", DEFAULT_BUSINESS_TZ),
    endUtc: localToUtc(addDaysYmd(ymd, 1), "00:00", DEFAULT_BUSINESS_TZ),
  };
}

function rangeUtc(from: string, to: string): { startUtc: Date; endUtc: Date } {
  return {
    startUtc: localToUtc(from, "00:00", DEFAULT_BUSINESS_TZ),
    // `to` inclusivo → inicio del día siguiente (exclusivo).
    endUtc: localToUtc(addDaysYmd(to, 1), "00:00", DEFAULT_BUSINESS_TZ),
  };
}

/** Nombres de servicios por booking (para enriquecer citas). */
async function serviceNamesByBooking(
  tdb: Parameters<Parameters<typeof withTenantContext>[1]>[0],
  bookingIds: string[],
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (bookingIds.length === 0) return map;
  const rows = await tdb
    .select({ bookingId: bookingServices.bookingId, name: services.name })
    .from(bookingServices)
    .innerJoin(services, eq(services.id, bookingServices.serviceId))
    .where(inArray(bookingServices.bookingId, bookingIds));
  for (const r of rows) {
    const arr = map.get(r.bookingId) ?? [];
    arr.push(r.name);
    map.set(r.bookingId, arr);
  }
  return map;
}

// ── Schemas compartidos ───────────────────────────────────────────────────────
export const ServiceSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  durationMinutes: z.number(),
  priceCop: z.number(),
  category: z.string().nullable(),
});

export const StaffSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  locationId: z.string().uuid().nullable(),
});

export const ClientSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
});

export const AvailableSlotSchema = z.object({
  staffId: z.string().uuid(),
  staffName: z.string(),
  locationId: z.string(),
  startIso: z.string(),
  startFormatted: z.string(),
});

// ── list_services ──────────────────────────────────────────────────────────────
export async function listServicesMcp(tenantId: string) {
  return withTenantContext(tenantId, async (tdb) => {
    const rows = await tdb
      .select({
        id: services.id,
        name: services.name,
        description: services.description,
        durationMinutes: services.durationMinutes,
        priceCents: services.priceCents,
        categoryName: serviceCategories.name,
      })
      .from(services)
      .leftJoin(serviceCategories, eq(services.categoryId, serviceCategories.id))
      .where(
        and(
          eq(services.tenantId, tenantId),
          eq(services.isActive, true),
          isNull(services.deletedAt),
        ),
      );

    return {
      services: rows.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        durationMinutes: r.durationMinutes,
        // priceCents ya está en pesos enteros en CO (no centavos reales)
        priceCop: r.priceCents,
        category: r.categoryName ?? null,
      })),
    };
  });
}

// ── list_staff ───────────────────────────────────────────────────────────────
export const ListStaffInputSchema = z.object({
  service_id: z.string().uuid().optional(),
});

export async function listStaffMcp(
  tenantId: string,
  params: z.infer<typeof ListStaffInputSchema>,
) {
  return withTenantContext(tenantId, async (tdb) => {
    const base = and(
      eq(staff.tenantId, tenantId),
      eq(staff.isActive, true),
      isNull(staff.deletedAt),
    );

    const rows = params.service_id
      ? await tdb
          .select({ id: staff.id, name: staff.name, locationId: staff.locationId })
          .from(staff)
          .innerJoin(staffServices, eq(staffServices.staffId, staff.id))
          .where(and(base, eq(staffServices.serviceId, params.service_id)))
      : await tdb
          .select({ id: staff.id, name: staff.name, locationId: staff.locationId })
          .from(staff)
          .where(base);

    return { staff: rows };
  });
}

// ── check_availability ───────────────────────────────────────────────────────
export const CheckAvailabilityInputSchema = z.object({
  service_id: z.string().uuid(),
  date: z.string(),
  staff_id: z.string().uuid().optional(),
  location_id: z.string().uuid().optional(),
});

export async function checkAvailabilityMcp(
  tenantId: string,
  params: z.infer<typeof CheckAvailabilityInputSchema>,
) {
  // checkAvailability filtra TODAS sus queries por tenantId (availability.ts),
  // por lo que el aislamiento se mantiene aunque no use el wrapper RLS.
  const result = await checkAvailability({
    tenantId,
    serviceId: params.service_id,
    date: params.date,
    staffId: params.staff_id,
    locationId: params.location_id,
  });

  if ("error" in result) {
    throw new Error(result.error);
  }

  return { slots: result };
}

// ── search_clients ───────────────────────────────────────────────────────────
export const SearchClientsInputSchema = z.object({
  query: z.string().min(1),
});

export async function searchClientsMcp(
  tenantId: string,
  params: z.infer<typeof SearchClientsInputSchema>,
) {
  return withTenantContext(tenantId, async (tdb) => {
    const pattern = `%${params.query}%`;
    const rows = await tdb
      .select({
        id: clients.id,
        name: clients.name,
        phone: clients.phone,
        email: clients.email,
      })
      .from(clients)
      .where(
        and(
          eq(clients.tenantId, tenantId),
          or(ilike(clients.name, pattern), ilike(clients.phone, pattern)),
        ),
      )
      .limit(20);

    return { clients: rows };
  });
}

// ── get_today_summary ─────────────────────────────────────────────────────────
// Panel del día en una sola llamada. Las ventas solo se incluyen para owner/admin.
export async function getTodaySummaryMcp(tenantId: string, role: string) {
  return withTenantContext(tenantId, async (tdb) => {
    const { startUtc, endUtc, ymd } = todayRangeUtc();
    const now = new Date();

    const todays = await tdb
      .select({
        id: bookings.id,
        startAt: bookings.startAt,
        status: bookings.status,
        staffId: bookings.staffId,
        clientId: bookings.clientId,
      })
      .from(bookings)
      .where(and(eq(bookings.tenantId, tenantId), gte(bookings.startAt, startUtc), lt(bookings.startAt, endUtc)))
      .orderBy(bookings.startAt);

    const active = todays.filter((b) => b.status !== "cancelled");
    const upcoming = active.filter((b) => b.startAt >= now).slice(0, 5);

    const svcMap = await serviceNamesByBooking(tdb, upcoming.map((b) => b.id));
    const staffIds = [...new Set(upcoming.map((b) => b.staffId))];
    const clientIds = [...new Set(upcoming.map((b) => b.clientId).filter(Boolean) as string[])];
    const staffRows = staffIds.length
      ? await tdb.select({ id: staff.id, name: staff.name }).from(staff).where(inArray(staff.id, staffIds))
      : [];
    const clientRows = clientIds.length
      ? await tdb.select({ id: clients.id, name: clients.name }).from(clients).where(inArray(clients.id, clientIds))
      : [];
    const staffName = new Map(staffRows.map((s) => [s.id, s.name]));
    const clientName = new Map(clientRows.map((c) => [c.id, c.name]));

    const [{ n: newClientsToday }] = (await tdb
      .select({ n: sql<number>`count(*)::int` })
      .from(clients)
      .where(and(eq(clients.tenantId, tenantId), gte(clients.createdAt, startUtc), lt(clients.createdAt, endUtc)))) as [{ n: number }];

    let salesToday: number | null = null;
    if (role === "owner" || role === "admin") {
      const [row] = await tdb
        .select({ total: sql<number>`coalesce(sum(${orders.totalCents}),0)::int` })
        .from(orders)
        .where(and(eq(orders.tenantId, tenantId), eq(orders.status, "closed"), gte(orders.closedAt, startUtc), lt(orders.closedAt, endUtc)));
      salesToday = Number(row?.total ?? 0);
    }

    return {
      date: ymd,
      currency: await tenantCurrency(tdb, tenantId),
      appointmentsToday: active.length,
      upcoming: upcoming.map((b) => ({
        bookingId: b.id,
        startIso: b.startAt.toISOString(),
        client: b.clientId ? (clientName.get(b.clientId) ?? null) : null,
        staff: staffName.get(b.staffId) ?? null,
        services: svcMap.get(b.id) ?? [],
        status: b.status,
      })),
      newClientsToday: Number(newClientsToday ?? 0),
      salesToday,
    };
  });
}

// ── list_appointments ─────────────────────────────────────────────────────────
export const ListAppointmentsInputSchema = z.object({
  date_from: z.string().regex(YMD, "Usa YYYY-MM-DD"),
  date_to: z.string().regex(YMD, "Usa YYYY-MM-DD"),
  status: z.enum(["pending", "confirmed", "in_progress", "completed", "cancelled", "no_show"]).optional(),
  staff: z.string().uuid().optional(),
  cursor: z.string().optional().describe("Cursor de paginación devuelto por la llamada anterior."),
  limit: z.number().int().min(1).max(50).optional().describe("Máximo 50. Default 25."),
});

export async function listAppointmentsMcp(
  tenantId: string,
  params: z.infer<typeof ListAppointmentsInputSchema>,
) {
  return withTenantContext(tenantId, async (tdb) => {
    const limit = Math.min(params.limit ?? 25, 50);
    const offset = Math.max(0, Number.parseInt(params.cursor ?? "0", 10) || 0);
    const { startUtc, endUtc } = rangeUtc(params.date_from, params.date_to);

    const rows = await tdb
      .select({
        id: bookings.id,
        startAt: bookings.startAt,
        endAt: bookings.endAt,
        status: bookings.status,
        staffId: bookings.staffId,
        clientId: bookings.clientId,
        staffName: staff.name,
        clientNameVal: clients.name,
      })
      .from(bookings)
      .leftJoin(staff, eq(staff.id, bookings.staffId))
      .leftJoin(clients, eq(clients.id, bookings.clientId))
      .where(
        and(
          eq(bookings.tenantId, tenantId),
          gte(bookings.startAt, startUtc),
          lt(bookings.startAt, endUtc),
          params.status ? eq(bookings.status, params.status) : undefined,
          params.staff ? eq(bookings.staffId, params.staff) : undefined,
        ),
      )
      .orderBy(bookings.startAt)
      .limit(limit + 1) // +1 para saber si hay más
      .offset(offset);

    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const svcMap = await serviceNamesByBooking(tdb, page.map((b) => b.id));

    return {
      appointments: page.map((b) => ({
        bookingId: b.id,
        startIso: b.startAt.toISOString(),
        endIso: b.endAt.toISOString(),
        status: b.status,
        staff: b.staffName ?? null,
        client: b.clientNameVal ?? null,
        services: svcMap.get(b.id) ?? [],
      })),
      nextCursor: hasMore ? String(offset + limit) : null,
    };
  });
}

// ── get_client ────────────────────────────────────────────────────────────────
export const GetClientInputSchema = z.object({
  client_id: z.string().uuid(),
});

export async function getClientMcp(
  tenantId: string,
  params: z.infer<typeof GetClientInputSchema>,
) {
  return withTenantContext(tenantId, async (tdb) => {
    const client = await tdb.query.clients.findFirst({
      where: and(eq(clients.id, params.client_id), eq(clients.tenantId, tenantId)),
      columns: {
        id: true, name: true, email: true, phone: true, documentId: true,
        city: true, notes: true, lifetimeValueCents: true, lastVisitAt: true, createdAt: true,
      },
    });
    if (!client) throw new Error("Cliente no encontrado");

    const history = await tdb
      .select({
        id: bookings.id,
        startAt: bookings.startAt,
        status: bookings.status,
        staffName: staff.name,
      })
      .from(bookings)
      .leftJoin(staff, eq(staff.id, bookings.staffId))
      .where(and(eq(bookings.tenantId, tenantId), eq(bookings.clientId, params.client_id)))
      .orderBy(desc(bookings.startAt))
      .limit(10);
    const svcMap = await serviceNamesByBooking(tdb, history.map((b) => b.id));

    const pkgs = await tdb
      .select({
        id: clientPackages.id,
        status: clientPackages.status,
        purchasedAt: clientPackages.purchasedAt,
        expiresAt: clientPackages.expiresAt,
        name: servicePackages.name,
      })
      .from(clientPackages)
      .innerJoin(servicePackages, eq(servicePackages.id, clientPackages.packageId))
      .where(and(eq(clientPackages.tenantId, tenantId), eq(clientPackages.clientId, params.client_id), eq(clientPackages.status, "active")));

    return {
      currency: await tenantCurrency(tdb, tenantId),
      client: {
        id: client.id,
        name: client.name,
        email: client.email,
        phone: client.phone,
        documentId: client.documentId,
        city: client.city,
        notes: client.notes,
        lifetimeValue: client.lifetimeValueCents,
        lastVisitIso: client.lastVisitAt ? client.lastVisitAt.toISOString() : null,
      },
      history: history.map((b) => ({
        bookingId: b.id,
        startIso: b.startAt.toISOString(),
        status: b.status,
        staff: b.staffName ?? null,
        services: svcMap.get(b.id) ?? [],
      })),
      activePackages: pkgs.map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        purchasedIso: p.purchasedAt.toISOString(),
        expiresIso: p.expiresAt ? p.expiresAt.toISOString() : null,
      })),
    };
  });
}

// ── get_sales_report (owner/admin) ─────────────────────────────────────────────
export const GetSalesReportInputSchema = z.object({
  date_from: z.string().regex(YMD, "Usa YYYY-MM-DD"),
  date_to: z.string().regex(YMD, "Usa YYYY-MM-DD"),
});

export async function getSalesReportMcp(
  tenantId: string,
  params: z.infer<typeof GetSalesReportInputSchema>,
) {
  return withTenantContext(tenantId, async (tdb) => {
    const { startUtc, endUtc } = rangeUtc(params.date_from, params.date_to);

    const rows = await tdb
      .select({ gateway: payments.gateway, total: sql<number>`coalesce(sum(${payments.amountCents}),0)::int` })
      .from(payments)
      .innerJoin(orders, eq(orders.id, payments.orderId))
      .where(
        and(
          eq(orders.tenantId, tenantId),
          eq(orders.status, "closed"),
          eq(payments.status, "completed"),
          gte(orders.closedAt, startUtc),
          lt(orders.closedAt, endUtc),
        ),
      )
      .groupBy(payments.gateway);

    const byMethod: Record<string, number> = { cash: 0, transfer: 0, card: 0 };
    for (const r of rows) byMethod[r.gateway] = Number(r.total);
    const total = Object.values(byMethod).reduce((s, n) => s + n, 0);

    return {
      from: params.date_from,
      to: params.date_to,
      currency: await tenantCurrency(tdb, tenantId),
      byMethod,
      total,
    };
  });
}

// ── get_low_stock (owner/admin) ────────────────────────────────────────────────
export const GetLowStockInputSchema = z.object({
  threshold: z.number().int().min(0).optional().describe("Umbral fijo. Si se omite, usa el mínimo de cada producto."),
});

export async function getLowStockMcp(
  tenantId: string,
  params: z.infer<typeof GetLowStockInputSchema>,
) {
  return withTenantContext(tenantId, async (tdb) => {
    const cond =
      params.threshold === undefined
        ? lte(products.stockQty, products.lowStockThreshold)
        : lte(products.stockQty, params.threshold);

    const rows = await tdb
      .select({
        id: products.id,
        name: products.name,
        sku: products.sku,
        stockQty: products.stockQty,
        lowStockThreshold: products.lowStockThreshold,
      })
      .from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.active, true), isNull(products.deletedAt), cond))
      .orderBy(products.stockQty);

    return { products: rows, count: rows.length };
  });
}
