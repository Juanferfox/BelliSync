import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  slots: vi.fn(),
  create: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@vitalsync/db", async () => ({
  ...await import("../../../../../packages/db/src/schema"),
  db: { select: mocks.select },
}));
vi.mock("@/lib/booking/availability", () => ({ getAvailableSlots: mocks.slots }));
vi.mock("@/lib/booking/create-core", () => ({ createBookingCore: mocks.create }));
vi.mock("@/lib/booking/timezone", () => ({
  DEFAULT_BUSINESS_TZ: "America/Bogota",
  getLocationTimezone: async () => "America/Bogota",
}));
vi.mock("@/lib/queues/reminders", () => ({ scheduleReminders: vi.fn(), cancelReminders: vi.fn() }));

import { checkAvailability } from "@/lib/agent/tools/check-availability";
import { createBookingTool } from "@/lib/agent/tools/create-booking-tool";
import { rescheduleBookingAgent } from "@/lib/agent/tools/reschedule-booking-agent";

const input = {
  tenantId: "00000000-0000-4000-8000-000000000001",
  serviceId: "00000000-0000-4000-8000-000000000002",
  staffId: "00000000-0000-4000-8000-000000000003",
  clientId: "00000000-0000-4000-8000-000000000004",
};

describe("guardas de fechas en las herramientas del bot", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-07T15:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());
  it("rechaza consultar un día pasado antes de acceder a la base", async () => {
    expect(await checkAvailability({ ...input, date: "2026-06-03" }))
      .toHaveProperty("error", expect.stringContaining("Hoy es 2026-10-07"));
    expect(mocks.select).not.toHaveBeenCalled();
    expect(mocks.slots).not.toHaveBeenCalled();
  });
  it("elimina horarios ya transcurridos de hoy antes de mostrar opciones", async () => {
    const query = (rows: unknown[]) => ({ from: () => ({ where: async () => rows }) });
    mocks.select
      .mockReturnValueOnce(query([{ durationMinutes: 60, name: "Servicio" }]))
      .mockReturnValueOnce(query([{ id: input.staffId, name: "Profesional", locationId: "sede" }]));
    mocks.slots.mockResolvedValue([
      "2026-10-07T14:30:00Z", "2026-10-07T15:00:00Z", "2026-10-07T15:30:00Z",
    ]);
    const result = await checkAvailability({ ...input, date: "2026-10-07", period: "morning" });
    expect(result).toEqual([expect.objectContaining({ startIso: "2026-10-07T15:30:00Z" })]);
  });
  it("impide crear una cita con un horario viejo del historial", async () => {
    expect(await createBookingTool({ ...input, startAt: "2026-06-03T15:00:00Z" }))
      .toHaveProperty("error", expect.stringContaining("ya pasó"));
    expect(mocks.select).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("impide reagendar hacia el pasado antes de modificar datos", async () => {
    expect(await rescheduleBookingAgent({
      tenantId: input.tenantId, bookingId: "booking", newStartAt: "2026-06-03T15:00:00Z",
      clientPhone: "test", tz: "America/Bogota",
    })).toHaveProperty("error", expect.stringContaining("ya pasó"));
  });
});
