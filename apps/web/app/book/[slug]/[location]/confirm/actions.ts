"use server";

import { pool } from "@vitalsync/db";
import {
  bookings,
  bookingServices,
  bookingResources,
  bookingStatusLog,
  services,
  serviceResources,
  clients,
  tenants,
  locations,
} from "@vitalsync/db";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, and } from "drizzle-orm";
import { issueOtp, verifyOtp } from "@/lib/otp/issue";
import { db } from "@vitalsync/db";
import { scheduleReminders } from "@/lib/queues/reminders";
import { createBookingToken } from "@/lib/booking/token";
import { sendWhatsAppText, confirmationMessage } from "@vitalsync/notifications";
import { tenantDefaultCountry } from "@/lib/tenant-country";
import { getAvailableSlots } from "@/lib/booking/availability";
import { DEFAULT_BUSINESS_TZ } from "@/lib/booking/timezone";

export async function sendOtp(
  tenantId: string,
  identifier: string,
  tenantSlug?: string,
): Promise<{ success: true } | { error: string }> {
  const { getTenantSubscription, hasActiveAccess } = await import("@/lib/subscription");
  const { headers } = await import("next/headers");
  const invalid = { error: "No fue posible enviar el código." };
  if (!tenantId) return invalid;
  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    columns: { id: true },
  }).catch(() => null);
  if (!tenant || !hasActiveAccess(await getTenantSubscription(tenantId).catch(() => null))) return invalid;
  const requestHeaders = await headers();
  // El ÚLTIMO valor de x-forwarded-for lo agrega nuestro proxy (Traefik); el
  // primero lo puede inventar el cliente para evadir el límite por IP.
  const ip = requestHeaders.get("x-real-ip")?.trim()
    || requestHeaders.get("x-forwarded-for")?.split(",").pop()?.trim() || undefined;
  return issueOtp(tenantId, identifier, tenantSlug, ip);
}

export async function confirmBooking(
  formData: FormData,
): Promise<{ success: true; bookingId: string } | { error: string }> {
  const tenantId = formData.get("tenantId") as string;
  const serviceId = formData.get("serviceId") as string;
  const staffId = formData.get("staffId") as string;
  const locationId = formData.get("locationId") as string;
  const startAt = formData.get("startAt") as string;
  const clientName = formData.get("clientName") as string;
  const clientEmail = (formData.get("clientEmail") as string) || null;
  const clientPhone = (formData.get("clientPhone") as string) || null;
  const otpCode = formData.get("otpCode") as string;
  const identifier = clientPhone || clientEmail;

  if (!tenantId || !serviceId || !staffId || !locationId || !startAt || !identifier || !otpCode) {
    return { error: "Missing required fields" };
  }

  const valid = await verifyOtp(tenantId, identifier, otpCode);
  if (!valid) return { error: "Invalid or expired OTP code" };

  // Service details — must belong to the tenant
  const svc = await db.query.services.findFirst({
    where: and(eq(services.id, serviceId), eq(services.tenantId, tenantId)),
  });
  if (!svc) return { error: "Service not found" };

  const bookingStart = new Date(startAt);
  if (Number.isNaN(bookingStart.getTime())) return { error: "Horario inválido" };
  const bookingEnd = new Date(bookingStart.getTime() + svc.durationMinutes * 60_000);

  // La sede debe ser del tenant y el horario uno de los que ofrece la agenda
  // pública para ese profesional (mismas reglas que la página de reservas:
  // horario laboral, ausencias y citas existentes). Un profesional de otro
  // tenant no tiene reglas aquí y queda sin horarios.
  const ownLocation = await db.query.locations.findFirst({
    where: and(eq(locations.id, locationId), eq(locations.tenantId, tenantId)),
    columns: { id: true },
  });
  if (!ownLocation) return { error: "Sede no encontrada" };
  const bookingYmd = new Intl.DateTimeFormat("en-CA", { timeZone: DEFAULT_BUSINESS_TZ }).format(bookingStart);
  const offered = await getAvailableSlots(tenantId, serviceId, staffId, bookingYmd, svc.durationMinutes);
  if (!offered.some((slot) => new Date(slot).getTime() === bookingStart.getTime())) {
    return { error: "Ese horario ya no está disponible. Elige otro." };
  }

  // Resources required by the service
  const requiredResources = await db
    .select({ resourceId: serviceResources.resourceId })
    .from(serviceResources)
    .where(eq(serviceResources.serviceId, serviceId));

  // País por defecto del tenant (ej. US para GioSpa): se asigna a clientes
  // nuevos y se usa para armar el indicativo al enviar la confirmación.
  const tenantForCountry = await db.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    columns: { settings: true },
  });
  const defaultCountry = tenantDefaultCountry(
    tenantForCountry?.settings as Record<string, unknown> | null,
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const tx = drizzle(client);

    // Find or create client — scoped to THIS tenant
    // Se identifica al cliente SOLO por el dato verificado con OTP
    // (`identifier`: teléfono si se dio, si no correo). Buscar por un correo
    // no verificado permitiría atribuirle la cita a otra persona.
    let clientId: string | null = null;
    if (clientPhone) {
      const existing = await db.query.clients.findFirst({
        where: and(eq(clients.tenantId, tenantId), eq(clients.phone, clientPhone)),
      });
      clientId = existing?.id ?? null;
    } else if (clientEmail) {
      const existing = await db.query.clients.findFirst({
        where: and(eq(clients.tenantId, tenantId), eq(clients.email, clientEmail)),
      });
      clientId = existing?.id ?? null;
    }

    if (!clientId) {
      const [c] = await tx
        .insert(clients)
        .values({ tenantId, name: clientName, email: clientEmail, phone: clientPhone, country: defaultCountry })
        .returning({ id: clients.id });
      clientId = c?.id ?? null;
    }

    // Insert booking
    const [booking] = await tx
      .insert(bookings)
      .values({
        tenantId,
        clientId,
        staffId,
        locationId,
        startAt: bookingStart,
        endAt: bookingEnd,
        status: "confirmed",
      })
      .returning({ id: bookings.id });

    if (!booking) {
      await client.query("ROLLBACK");
      return { error: "Failed to create booking" };
    }

    // Insert booking service snapshot
    await tx.insert(bookingServices).values({
      bookingId: booking.id,
      serviceId,
      priceCents: svc.priceCents,
      durationMinutes: svc.durationMinutes,
      commissionCents: Math.round(svc.priceCents * (svc.commissionPercent / 100)),
      sortOrder: 0,
    });

    // Allocate resources (triggers GIST exclusion constraint if double-booked)
    if (requiredResources.length > 0) {
      await tx.insert(bookingResources).values(
        requiredResources.map(({ resourceId }) => ({
          bookingId: booking.id,
          resourceId,
          startAt: bookingStart,
          endAt: bookingEnd,
        })),
      );
    }

    await tx.insert(bookingStatusLog).values({
      bookingId: booking.id,
      toStatus: "confirmed",
    });

    await client.query("COMMIT");

    await scheduleReminders(tenantId, booking.id, bookingStart).catch(
      (err) => console.error("[reminders] Failed to schedule:", err),
    );

    // ── WhatsApp confirmation (fire-and-forget) ───────────────────────────
    // Gate de plan: WhatsApp es feature Plus+. Starter no envía.
    const { getTenantSubscription } = await import("@/lib/subscription");
    const { hasFeature } = await import("@/lib/entitlements");
    const sub = await getTenantSubscription(tenantId).catch(() => null);

    if (clientPhone && hasFeature(sub?.plan, "whatsapp")) {
      const tenant = await db.query.tenants.findFirst({
        where: eq(tenants.id, tenantId),
        columns: { name: true, slug: true },
      });

      const text = confirmationMessage({
        businessName: tenant?.name ?? "BelliSync",
        clientName: clientName,
        serviceName: svc.name,
        date: bookingStart.toLocaleDateString("es-CO"),
        time: bookingStart.toLocaleTimeString("es-CO", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        manageUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/book/${encodeURIComponent(tenantId)}/manage?token=${createBookingToken(booking.id)}`,
      });

      sendWhatsAppText(tenantId, clientPhone, text, "booking_confirmation", booking.id, tenant?.slug, defaultCountry).catch(
        (err) => console.error("[whatsapp] confirmation failed:", err),
      );
    }

    return { success: true, bookingId: booking.id };
  } catch (err) {
    await client.query("ROLLBACK");
    // Surface double-booking specifically
    if (err instanceof Error && err.message.includes("no_double_booking")) {
      return { error: "This slot is no longer available. Please choose another time." };
    }
    throw err;
  } finally {
    client.release();
  }
}
