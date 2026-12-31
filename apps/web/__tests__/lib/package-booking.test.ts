import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { createSchemaFixture } from "../helpers/schema-fixture";

const fixture = vi.hoisted(() => ({
  tenant: "00000000-0000-4000-8000-000000000001", client: "00000000-0000-4000-8000-000000000002",
  service: "00000000-0000-4000-8000-000000000003", staff: "00000000-0000-4000-8000-000000000004",
  location: "00000000-0000-4000-8000-000000000005", pkg: "00000000-0000-4000-8000-000000000006",
  cp: "00000000-0000-4000-8000-000000000007", item: "00000000-0000-4000-8000-000000000008",
  session: "00000000-0000-4000-8000-000000000009",
}));
const membership = vi.hoisted(() => ({ require: vi.fn(), revalidate: vi.fn() }));
vi.mock("@/lib/require-membership", () => ({ requireMembership: membership.require }));
vi.mock("@/lib/require-feature", () => ({ actionHasFeature: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: membership.revalidate }));
const notifications = vi.hoisted(() => ({ whatsapp: vi.fn().mockResolvedValue(undefined) }));
vi.mock("server-only", () => ({}));
vi.mock("@vitalsync/db", async () => {
  const schema = await import("../../../../packages/db/src/schema");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { createRequire } = await import("node:module");
  const { Pool } = createRequire(new URL("../../../../packages/db/package.json", import.meta.url))("pg");
  const pool = new Pool({ connectionString: process.env.BOOKING_TEST_DATABASE_URL });
  const db = drizzle(pool, { schema });
  return { ...schema, pool, db, withTenantContext: async (_tenantId: string, fn: (database: typeof db) => Promise<unknown>) => fn(db) };
});
vi.mock("@/lib/queues/reminders", () => ({ scheduleReminders: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/google-calendar", () => ({ syncBookingCreated: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/subscription", () => ({ getTenantSubscription: vi.fn().mockResolvedValue({ plan: "starter" }) }));
vi.mock("@vitalsync/notifications", async () => ({
  ...await import("../../../../packages/notifications/src/whatsapp/templates"),
  sendWhatsAppText: notifications.whatsapp, sendEmail: vi.fn(),
}));

const { Pool } = createRequire(new URL("../../../../packages/db/package.json", import.meta.url))("pg");
const url = process.env.BOOKING_TEST_DATABASE_URL;
describe.skipIf(!url)("agenda de sesiones existentes (PostgreSQL)", () => {
  const pool = new Pool({ connectionString: url });
  let core: typeof import("@/lib/booking/create-core");
  let packages: typeof import("@/lib/booking/package-sessions");
  const input = { tenantId: fixture.tenant, clientId: fixture.client, staffId: fixture.staff,
    locationId: fixture.location, serviceIds: [fixture.service], packageSessionId: fixture.session,
    startAt: "2026-12-01T14:00:00Z" };
  beforeAll(async () => {
    membership.require.mockResolvedValue({ tenantId: fixture.tenant, userId: "fixture-user", role: "owner" });
    await createSchemaFixture(pool);
    // La disponibilidad ya tiene sus pruebas; aquí se aísla la reserva de sesiones.
    await pool.query("CREATE FUNCTION is_slot_available(uuid,timestamptz,timestamptz,uuid,uuid[],text) RETURNS TABLE(available boolean,reason text) LANGUAGE sql AS $$ SELECT true,NULL::text $$");
    await pool.query("INSERT INTO tenants (id,slug,name) VALUES ($1,'booking-fixture','Prueba')", [fixture.tenant]);
    await pool.query("INSERT INTO clients (id,tenant_id,name) VALUES ($1,$2,'Cliente de prueba')", [fixture.client, fixture.tenant]);
    await pool.query("INSERT INTO services (id,tenant_id,name,duration_minutes,price_cents) VALUES ($1,$2,'Servicio',60,50000)", [fixture.service, fixture.tenant]);
    await pool.query("INSERT INTO locations (id,tenant_id,name,slug,timezone) VALUES ($1,$2,'Sede','sede','America/Bogota')", [fixture.location, fixture.tenant]);
    await pool.query("INSERT INTO service_packages (id,tenant_id,name) VALUES ($1,$2,'Paquete iniciado')", [fixture.pkg, fixture.tenant]);
    await pool.query("INSERT INTO package_items (id,package_id,service_id,sessions) VALUES ($1,$2,$3,3)", [fixture.item, fixture.pkg, fixture.service]);
    await pool.query("INSERT INTO client_packages (id,tenant_id,client_id,package_id) VALUES ($1,$2,$3,$4)", [fixture.cp, fixture.tenant, fixture.client, fixture.pkg]);
    await pool.query("INSERT INTO client_package_sessions (client_package_id,package_item_id,session_number,status,completed_at) VALUES ($1,$2,1,'completed',now()),($1,$2,2,'completed',now())", [fixture.cp, fixture.item]);
    await pool.query("INSERT INTO client_package_sessions (id,client_package_id,package_item_id,session_number) VALUES ($1,$2,$3,3)", [fixture.session, fixture.cp, fixture.item]);
    core = await import("@/lib/booking/create-core");
    packages = await import("@/lib/booking/package-sessions");
  });
  afterAll(async () => { const { pool: appPool } = await import("@vitalsync/db"); await appPool.end(); await pool.end(); });
  it("la creación desde agenda devuelve el cliente persistido para seleccionarlo", async () => {
    const { createClient } = await import("@/app/(tenant)/clients/actions");
    const form = new FormData(); form.set("name", "Nuevo cliente en agenda"); form.set("phone", "3000000001");
    const result = await createClient(form);
    expect(result).toHaveProperty("success", true);
    if (!("client" in result)) throw new Error("No devolvió el cliente creado");
    const { rows: [client] } = await pool.query("SELECT name,phone,tenant_id FROM clients WHERE id=$1", [result.client.id]);
    expect(client).toEqual({ name: "Nuevo cliente en agenda", phone: "3000000001", tenant_id: fixture.tenant });
  });
  it("editar el perfil actualiza el mismo registro y refresca tabla y perfil", async () => {
    const { updateClient } = await import("@/app/(tenant)/clients/actions");
    const form = new FormData(); form.set("name", "Cliente actualizado desde perfil"); form.set("phone", "3000000000");
    membership.revalidate.mockClear();
    expect(await updateClient(fixture.client, form)).toHaveProperty("success", true);
    const { rows: [client] } = await pool.query("SELECT name FROM clients WHERE id=$1", [fixture.client]);
    expect(client.name).toBe("Cliente actualizado desde perfil");
    expect(membership.revalidate).toHaveBeenCalledWith("/clients");
    expect(membership.revalidate).toHaveBeenCalledWith(`/clients/${fixture.client}`);
  });
  it("bloquea ediciones de clientes ajenos y la creación sin sesión", async () => {
    const { updateClient, createClient } = await import("@/app/(tenant)/clients/actions");
    const form = new FormData(); form.set("name", "Cambio no permitido");
    expect(await updateClient(fixture.staff, form)).toHaveProperty("error", "Cliente no encontrado");
    membership.require.mockResolvedValueOnce(null);
    expect(await createClient(form)).toHaveProperty("error", "Unauthorized");
  });
  it("mantiene las sesiones 1 y 2 realizadas y ofrece la sesión 3", async () => {
    expect(await packages.listBookablePackageSessions(fixture.tenant, fixture.client))
      .toEqual([expect.objectContaining({ id: fixture.session, sessionNumber: 3, totalSessions: 3, packageName: "Paquete iniciado" })]);
  });
  it("rechaza sesiones de otro cliente o tenant", async () => {
    expect(await core.createBookingCore({ ...input, clientId: fixture.location })).toHaveProperty("error");
    expect(await core.createBookingCore({ ...input, tenantId: fixture.location })).toHaveProperty("error");
  });
  it("rechaza un servicio que no corresponde a la sesión", async () => {
    await pool.query("INSERT INTO services (id,tenant_id,name,duration_minutes) VALUES ($1,$2,'Otro servicio',60)", [fixture.staff, fixture.tenant]);
    expect(await core.createBookingCore({ ...input, serviceIds: [fixture.staff] })).toHaveProperty("error", "El servicio no corresponde a la sesión del paquete");
  });
  it("rechaza paquetes vencidos o pausados y no reinicia las sesiones", async () => {
    await pool.query("UPDATE client_packages SET expires_at='2026-01-01T12:00:00Z' WHERE id=$1", [fixture.cp]);
    expect(await packages.listBookablePackageSessions(fixture.tenant, fixture.client)).toEqual([]);
    expect(await core.createBookingCore(input)).toHaveProperty("error", "El paquete vence antes de la fecha de la cita");
    await pool.query("UPDATE client_packages SET expires_at=null,status='paused' WHERE id=$1", [fixture.cp]);
    expect(await packages.listBookablePackageSessions(fixture.tenant, fixture.client)).toEqual([]);
    expect(await core.createBookingCore(input)).toHaveProperty("error");
    await pool.query("UPDATE client_packages SET status='active' WHERE id=$1", [fixture.cp]);
  });
  it("solo una reserva simultánea gana y no descuenta ni cobra la sesión al agendar", async () => {
    const results = await Promise.all([core.createBookingCore(input), core.createBookingCore(input)]);
    expect(results.filter((result) => "success" in result)).toHaveLength(1);
    expect(results.filter((result) => "error" in result)).toHaveLength(1);
    const { rows: [session] } = await pool.query("SELECT status,completed_at,booking_id FROM client_package_sessions WHERE id=$1", [fixture.session]);
    expect(session.status).toBe("pending"); expect(session.completed_at).toBeNull(); expect(session.booking_id).toBeTruthy();
    const { rows: [service] } = await pool.query("SELECT price_cents FROM booking_services");
    expect(service.price_cents).toBe(0);
    expect(await packages.listBookablePackageSessions(fixture.tenant, fixture.client)).toEqual([]);
  });
  it("permite reagendar la misma sesión después de cancelar", async () => {
    await pool.query("UPDATE bookings SET status='cancelled'");
    expect((await packages.listBookablePackageSessions(fixture.tenant, fixture.client))[0]?.sessionNumber).toBe(3);
    expect(await core.createBookingCore({ ...input, startAt: "2026-12-02T14:00:00Z" })).toHaveProperty("success", true);
  });
  it("el recordatorio de WhatsApp incluye el paquete real y la sesión 3", async () => {
    await pool.query("UPDATE clients SET phone='3000000000' WHERE id=$1", [fixture.client]);
    await pool.query("INSERT INTO tenant_subscriptions (tenant_id,plan,status,current_period_start,current_period_end) VALUES ($1,'plus','active','2026-01-01','2027-01-01')", [fixture.tenant]);
    const { sendReminderProcessor } = await import("../../../../workers/jobs/src/processors/send-reminder");
    const { rows: [session] } = await pool.query("SELECT booking_id FROM client_package_sessions WHERE id=$1", [fixture.session]);
    await sendReminderProcessor({ data: { tenantId: fixture.tenant, bookingId: session.booking_id, type: "24h" } } as never);
    expect(notifications.whatsapp).toHaveBeenCalledWith(fixture.tenant, "3000000000",
      expect.stringContaining("📦 *Paquete:* Paquete iniciado"), "reminder_24h", session.booking_id, "booking-fixture", "CO");
    expect(notifications.whatsapp.mock.calls.at(-1)?.[2]).toContain("🔢 *Sesión:* 3");
  });
  it("no envía recordatorios de citas canceladas", async () => {
    notifications.whatsapp.mockClear();
    const { sendReminderProcessor } = await import("../../../../workers/jobs/src/processors/send-reminder");
    const { rows: [cancelled] } = await pool.query("SELECT id FROM bookings WHERE status='cancelled'");
    await sendReminderProcessor({ data: { tenantId: fixture.tenant, bookingId: cancelled.id, type: "2h" } } as never);
    expect(notifications.whatsapp).not.toHaveBeenCalled();
  });
  it("completar la cita realiza la sesión 3 y termina el paquete", async () => {
    const { db } = await import("@vitalsync/db");
    const { completePackageSessionsForBooking } = await import("@/lib/booking/complete-package-session");
    const { rows: [session] } = await pool.query("SELECT booking_id FROM client_package_sessions WHERE id=$1", [fixture.session]);
    await db.transaction((tx) => completePackageSessionsForBooking(tx, fixture.tenant, session.booking_id));
    await db.transaction((tx) => completePackageSessionsForBooking(tx, fixture.tenant, session.booking_id));
    const { rows: [completed] } = await pool.query("SELECT status,completed_at FROM client_package_sessions WHERE id=$1", [fixture.session]);
    expect(completed.status).toBe("completed"); expect(completed.completed_at).toBeTruthy();
    const { rows: [pkg] } = await pool.query("SELECT status FROM client_packages WHERE id=$1", [fixture.cp]);
    expect(pkg.status).toBe("completed");
    expect(await packages.listBookablePackageSessions(fixture.tenant, fixture.client)).toEqual([]);
  });
  it("dos sesiones completadas en paralelo cierran el paquete sin perder avance", async () => {
    await pool.query("UPDATE client_packages SET status='active' WHERE id=$1", [fixture.cp]);
    const { rows: added } = await pool.query("INSERT INTO client_package_sessions (client_package_id,package_item_id,session_number) VALUES ($1,$2,4),($1,$2,5) RETURNING id", [fixture.cp, fixture.item]);
    const booked = await Promise.all(added.map((session: { id: string }, index: number) => core.createBookingCore({
      ...input, packageSessionId: session.id, startAt: `2026-12-${String(3 + index).padStart(2, "0")}T14:00:00Z`,
    })));
    expect(booked.every((booking) => "success" in booking)).toBe(true);
    const { db } = await import("@vitalsync/db");
    const { completePackageSessionsForBooking } = await import("@/lib/booking/complete-package-session");
    await Promise.all(booked.map((booking) => {
      if (!("bookingId" in booking)) throw new Error("No se reservó la sesión");
      return db.transaction((tx) => completePackageSessionsForBooking(tx, fixture.tenant, booking.bookingId));
    }));
    const { rows: [pkg] } = await pool.query("SELECT status FROM client_packages WHERE id=$1", [fixture.cp]);
    expect(pkg.status).toBe("completed");
  });

});
