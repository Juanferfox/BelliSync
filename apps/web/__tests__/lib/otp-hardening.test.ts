import { beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
const state = vi.hoisted(() => ({ rows: [] as any[], windows: new Map<string, number>(), redisDown: false, tenant: true, access: true, headers: new Map<string, string>() }));
vi.mock("drizzle-orm", () => ({
  eq: (k: string, v: unknown) => (r: any) => r[k] === v,
  lt: (k: string, v: number) => (r: any) => r[k] < v,
  gt: (k: string, v: Date) => (r: any) => r[k] > v,
  and: (...fs: any[]) => (r: any) => fs.every((f) => f(r)), sql: () => "increment",
}));
vi.mock("@vitalsync/db", () => {
  const columns = Object.fromEntries(["id", "tenantId", "identifier", "createdAt", "expiresAt", "attempts", "codeHash"].map((k) => [k, k]));
  return { otpCodes: columns, tenants: { id: "id" }, db: {
    query: { tenants: { findFirst: vi.fn(async () => state.tenant ? { id: "tenant", settings: null } : null) } },
    select: (fields?: unknown) => ({ from: () => ({ where: (f: any) => {
      const rows = state.rows.filter(f); return fields ? Promise.resolve([{ count: rows.length }]) : { limit: async () => rows.slice(0, 1).map((r) => ({ ...r })) };
    } }) }),
    insert: () => ({ values: async (v: any) => { state.rows.push({ ...v, id: crypto.randomUUID(), attempts: 0, createdAt: new Date() }); } }),
    update: () => ({ set: () => ({ where: (f: any) => ({ returning: async () => {
      const rows = state.rows.filter(f); rows.forEach((r) => r.attempts++); return rows.map((r) => ({ ...r }));
    } }) }) }),
    delete: () => ({ where: (f: any) => {
      const remove = () => { const rows = state.rows.filter(f); state.rows = state.rows.filter((r) => !f(r)); return rows; };
      return { then: (resolve: any) => Promise.resolve(remove()).then(resolve), returning: async () => remove() };
    } }),
  } };
});
vi.mock("@/lib/mcp/redis", () => ({ getMcpRedis: () => ({ eval: async (_s: string, count: number, ...args: any[]) => {
  if (state.redisDown) throw new Error("offline");
  const keys = args.slice(0, count) as string[]; const limits = args.slice(count + 2) as number[];
  if (keys.some((key, i) => (state.windows.get(key) ?? 0) >= limits[i])) return 0;
  keys.forEach((key) => state.windows.set(key, (state.windows.get(key) ?? 0) + 1)); return 1;
} }) }));
vi.mock("resend", () => ({ Resend: class { emails = { send: async () => ({}) }; } }));
vi.mock("@vitalsync/notifications", () => ({ sendWhatsAppText: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/tenant-country", () => ({ tenantDefaultCountry: () => "CO" }));
vi.mock("@/lib/subscription", () => ({ getTenantSubscription: async () => ({}), hasActiveAccess: () => state.access }));
vi.mock("next/headers", () => ({ headers: async () => ({ get: (key: string) => state.headers.get(key) ?? null }) }));
vi.mock("drizzle-orm/node-postgres", () => ({ drizzle: vi.fn() }));
vi.mock("@/lib/queues/reminders", () => ({ scheduleReminders: vi.fn() }));
vi.mock("@/lib/booking/token", () => ({ createBookingToken: vi.fn() }));
vi.mock("@/lib/booking/availability", () => ({ getAvailableSlots: vi.fn() }));
vi.mock("@/lib/booking/timezone", () => ({ DEFAULT_BUSINESS_TZ: "UTC" }));
import { sendOtp } from "@/app/book/[slug]/[location]/confirm/actions";
import { issueOtp, verifyOtp } from "@/lib/otp/issue";
const hash = (code: string) => crypto.createHash("sha256").update(code).digest("hex");
const row = (identifier: string) => ({ id: crypto.randomUUID(), tenantId: "tenant", identifier, attempts: 0, codeHash: hash("123456"), createdAt: new Date(), expiresAt: new Date(Date.now() + 60000) });
beforeEach(() => { state.rows = []; state.windows.clear(); state.redisDown = false; state.tenant = true; state.access = true; state.headers.clear(); });
describe("OTP hardening", () => {
  it("normaliza correo y teléfono al emitir y verificar", async () => {
    await issueOtp("tenant", "  USER@Example.COM  "); expect(state.rows[0].identifier).toBe("user@example.com");
    state.rows[0].codeHash = hash("123456"); expect(await verifyOtp("tenant", " User@EXAMPLE.com ", "123456")).toBe(true);
    await issueOtp("tenant", "+57 (300) 123-4567"); expect(state.rows[0].identifier).toBe("573001234567");
    state.rows[0].codeHash = hash("123456"); expect(await verifyOtp("tenant", "+57 300 123 4567", "123456")).toBe(true);
  });
  it("invalida OTP previos del mismo tenant e identificador", async () => {
    state.rows.push(row("user@example.com"), { ...row("user@example.com"), tenantId: "otro" });
    await issueOtp("tenant", "USER@example.com"); expect(state.rows).toHaveLength(2);
    expect(state.rows.filter((r) => r.tenantId === "tenant")[0].codeHash).not.toBe(hash("123456"));
  });
  it("rechaza el sexto intento", async () => {
    state.rows.push(row("user@example.com"));
    for (let i = 0; i < 5; i++) expect(await verifyOtp("tenant", "user@example.com", "000000")).toBe(false);
    expect(await verifyOtp("tenant", "user@example.com", "123456")).toBe(false);
  });
  it("permite un solo consumo concurrente", async () => {
    state.rows.push(row("user@example.com"));
    const results = await Promise.all([verifyOtp("tenant", "user@example.com", "123456"), verifyOtp("tenant", "user@example.com", "123456")]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });
  it("rechaza tenant inexistente o sin acceso y utiliza la IP reenviada", async () => {
    state.tenant = false;
    expect(await sendOtp("tenant", "user@example.com")).toHaveProperty("error");
    state.tenant = true; state.access = false;
    expect(await sendOtp("tenant", "user@example.com")).toHaveProperty("error");
    expect(state.rows).toHaveLength(0);
    state.access = true; state.headers.set("x-forwarded-for", "192.0.2.1, 10.0.0.1");
    for (let i = 0; i < 10; i++) expect(await sendOtp("tenant", `sender${i}@example.com`)).toEqual({ success: true });
    expect(await sendOtp("tenant", "blocked@example.com")).toHaveProperty("error");
  });
  it("limita por identificador y tenant", async () => {
    for (let i = 0; i < 3; i++) expect(await issueOtp("tenant", "user@example.com")).toEqual({ success: true });
    expect(await issueOtp("tenant", "USER@example.com")).toHaveProperty("error");
    state.windows.clear();
    for (let i = 0; i < 20; i++) expect(await issueOtp("tenant", `unique${i}@example.com`)).toEqual({ success: true });
    expect(await issueOtp("tenant", "last@example.com")).toHaveProperty("error");
  });
  it("advierte y usa el límite por BD cuando Redis falla", async () => {
    state.redisDown = true;
    state.rows.push(row("user@example.com"), row("user@example.com"), row("user@example.com"));
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await issueOtp("tenant", "USER@example.com")).toHaveProperty("error");
    expect(warning).toHaveBeenCalled(); warning.mockRestore();
  });
  it("limita a diez envíos por IP aunque cambien los identificadores", async () => {
    for (let i = 0; i < 10; i++) expect(await issueOtp("tenant", `user${i}@example.com`, undefined, "192.0.2.1")).toEqual({ success: true });
    expect(await issueOtp("tenant", "other@example.com", undefined, "192.0.2.1")).toHaveProperty("error");
  });
});
