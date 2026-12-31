import "server-only";
import { db, pool } from "@vitalsync/db";
import { eq, and, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import {
  bookings,
  bookingServices,
  bookingResources,
  bookingStatusLog,
  services,
  serviceResources,
  clients,
  tenants,
  clientPackageSessions,
} from "@vitalsync/db";
import { scheduleReminders } from "@/lib/queues/reminders";
import { sendWhatsAppText, confirmationMessage } from "@vitalsync/notifications";

export interface CreateBookingInput {
  tenantId: string;
  clientId?: string | null;
  staffId: string;
  locationId: string;
  startAt: string; // ISO UTC
  serviceIds: string[];
  notes?: string | null;
  packageSessionId?: string | null;
}

export type CreateBookingResult =
  | { success: true; bookingId: string }
  | { error: string };

/**
 * Pure booking creation — accepts explicit tenantId instead of getTenantContext().
 * Used by the web server action (thin wrapper) and by the VitalBot agent tools.
 */
export async function createBookingCore(
  input: CreateBookingInput,
): Promise<CreateBookingResult> {
  const { tenantId, clientId, staffId, locationId, startAt, serviceIds: sIds, notes } = input;

  const serviceList = await db
    .select({
      id: services.id,
      name: services.name,
      durationMinutes: services.durationMinutes,
      priceCents: services.priceCents,
      commissionPercent: services.commissionPercent,
    })
    .from(services)
    .where(and(eq(services.tenantId, tenantId), inArray(services.id, sIds)));

  if (serviceList.length !== sIds.length) {
    return { error: "One or more services not found" };
  }

  let currentStart = new Date(startAt);
  const serviceSlots = serviceList.map((svc) => {
    const slotStart = new Date(currentStart);
    const slotEnd = new Date(currentStart.getTime() + svc.durationMinutes * 60_000);
    currentStart = slotEnd;
    return { ...svc, slotStart, slotEnd };
  });
  const bookingEndAt = currentStart;

  const resourceRows = await db
    .select({ resourceId: serviceResources.resourceId })
    .from(serviceResources)
    .where(inArray(serviceResources.serviceId, sIds));
  const resourceIds = [...new Set(resourceRows.map((r) => r.resourceId))];

  // Zona horaria de la sede (fallback al default si no está configurada).
  const { getLocationTimezone } = await import("./timezone");
  const tz = await getLocationTimezone(locationId);

  let packageInfo: { packageName: string; sessionNumber: number } | undefined;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (input.packageSessionId) {
      // Orden de bloqueo compartido con completar: paquete primero, sesión después.
      await client.query(`SELECT cp.id FROM client_packages cp
        JOIN client_package_sessions s ON s.client_package_id = cp.id
        WHERE s.id = $1 AND cp.tenant_id = $2 AND cp.client_id = $3
        FOR UPDATE OF cp`, [input.packageSessionId, tenantId, clientId ?? null]);
      // Dos agendas no pueden reservar la misma sesión.
      const { rows: [session] } = await client.query<{
        status: string; package_status: string; expires_at: Date | null;
        service_id: string | null; previous_booking_status: string | null;
        booking_id: string | null; package_name: string; session_number: number;
      }>(`SELECT s.status, s.booking_id, s.session_number, cp.status AS package_status,
          cp.expires_at, pi.service_id, p.name AS package_name,
          b.status AS previous_booking_status
        FROM client_package_sessions s
        JOIN client_packages cp ON cp.id = s.client_package_id
        JOIN package_items pi ON pi.id = s.package_item_id AND pi.package_id = cp.package_id
        JOIN service_packages p ON p.id = cp.package_id AND p.tenant_id = cp.tenant_id
        LEFT JOIN bookings b ON b.id = s.booking_id
        WHERE s.id = $1 AND cp.tenant_id = $2 AND cp.client_id = $3
        FOR UPDATE OF s, cp`, [input.packageSessionId, tenantId, clientId ?? null]);
      let error: string | null = null;
      if (!session) error = "La sesión no pertenece a este cliente";
      else if (session.package_status !== "active" || session.status !== "pending") error = "La sesión o el paquete ya no están disponibles";
      else if (session.booking_id && !["cancelled", "no_show"].includes(session.previous_booking_status ?? "")) error = "Esta sesión ya tiene una cita agendada";
      else if (sIds.length !== 1 || session.service_id !== sIds[0]) error = "El servicio no corresponde a la sesión del paquete";
      else if (session.expires_at) {
        const { utcToLocalParts } = await import("@/lib/date-utils");
        if (utcToLocalParts(session.expires_at, tz).ymd < utcToLocalParts(new Date(startAt), tz).ymd) error = "El paquete vence antes de la fecha de la cita";
      }
      if (error) { await client.query("ROLLBACK"); return { error }; }
      packageInfo = { packageName: session!.package_name, sessionNumber: session!.session_number };
    }

    const availResult = await client.query(
      `SELECT * FROM is_slot_available($1, $2, $3, $4, $5, $6)`,
      [tenantId, startAt, bookingEndAt.toISOString(), staffId,
       resourceIds.length > 0 ? resourceIds : null, tz],
    );
    if (!availResult.rows[0]?.available) {
      await client.query("ROLLBACK");
      return { error: availResult.rows[0]?.reason ?? "Slot not available" };
    }

    const scopedDb = drizzle(client, {
      schema: { bookings, bookingServices, bookingResources, bookingStatusLog, clientPackageSessions },
    });

    const [booking] = await scopedDb
      .insert(bookings)
      .values({
        tenantId,
        clientId: clientId ?? null,
        staffId,
        locationId,
        startAt: new Date(startAt),
        endAt: bookingEndAt,
        status: "confirmed",
        notes,
      })
      .returning({ id: bookings.id });

    if (!booking) {
      await client.query("ROLLBACK");
      return { error: "Failed to create booking" };
    }

    for (let i = 0; i < serviceSlots.length; i++) {
      const s = serviceSlots[i]!;
      await scopedDb.insert(bookingServices).values({
        bookingId: booking.id,
        serviceId: s.id,
        // La sesión ya está incluida en el paquete; no se cobra otra vez en POS.
        priceCents: input.packageSessionId ? 0 : s.priceCents,
        durationMinutes: s.durationMinutes,
        commissionCents: Math.round(s.priceCents * (s.commissionPercent / 100)),
        sortOrder: i,
      });
    }

    for (const slot of serviceSlots) {
      for (const rId of resourceIds) {
        await scopedDb.insert(bookingResources).values({
          bookingId: booking.id,
          resourceId: rId,
          startAt: slot.slotStart,
          endAt: slot.slotEnd,
        });
      }
    }

    await scopedDb.insert(bookingStatusLog).values({
      bookingId: booking.id,
      toStatus: "confirmed",
    });

    if (input.packageSessionId) {
      await scopedDb.update(clientPackageSessions)
        .set({ bookingId: booking.id, updatedAt: new Date() })
        .where(eq(clientPackageSessions.id, input.packageSessionId));
    }
    await client.query("COMMIT");

    await scheduleReminders(tenantId, booking.id, new Date(startAt)).catch(
      (err) => console.error("[reminders] Failed to schedule:", err),
    );

    // ── Google Calendar (fire-and-forget, nunca bloquea la cita) ──────────
    {
      const { syncBookingCreated } = await import("@/lib/google-calendar");
      syncBookingCreated(booking.id).catch((err) =>
        console.error("[gcal] create sync failed:", err),
      );
    }

    // ── WhatsApp confirmation (fire-and-forget) ───────────────────────────
    // Gate de plan: WhatsApp es feature Plus+. Starter no envía.
    const { getTenantSubscription } = await import("@/lib/subscription");
    const { hasFeature } = await import("@/lib/entitlements");
    const sub = await getTenantSubscription(tenantId).catch(() => null);

    if (clientId && hasFeature(sub?.plan, "whatsapp")) {
      const [clientRow, tenantRow] = await Promise.all([
        db.query.clients.findFirst({
          where: and(eq(clients.id, clientId), eq(clients.tenantId, tenantId)),
          columns: { name: true, phone: true, country: true },
        }),
        db.query.tenants.findFirst({
          where: eq(tenants.id, tenantId),
          columns: { name: true, slug: true },
        }),
      ]);

      if (clientRow?.phone) {
        const serviceNames = serviceList.map((s) => s.name ?? "").join(", ");
        const bookingStart = new Date(startAt);
        const text = confirmationMessage({
          businessName: tenantRow?.name ?? "BelliSync",
          clientName: clientRow.name,
          serviceName: serviceNames,
          ...packageInfo,
          date: bookingStart.toLocaleDateString("es-CO", { timeZone: tz }),
          time: bookingStart.toLocaleTimeString("es-CO", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: tz,
          }),
        });

        sendWhatsAppText(tenantId, clientRow.phone, text, "booking_confirmation", booking.id, tenantRow?.slug, clientRow.country ?? undefined).catch(
          (err) => console.error("[whatsapp] confirmation failed:", err),
        );
      }
    }

    return { success: true, bookingId: booking.id };
  } catch (error) {
    await client.query("ROLLBACK");
    if (error instanceof Error && (error as { code?: string }).code === "23P01") {
      return { error: "Este horario ya fue reservado. Elige otro." };
    }
    throw error;
  } finally {
    client.release();
  }
}
