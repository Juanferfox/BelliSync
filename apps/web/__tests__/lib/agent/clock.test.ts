import { describe, expect, it } from "vitest";
import { bookingDateError, bookingStartError, buildTemporalContext, correctReplyWeekdays } from "@/lib/agent/clock";

const TZ = "America/Bogota";
const NOW = new Date("2026-10-08T02:00:00Z"); // 7 de octubre, 21:00 en Bogotá.

describe("reloj del bot", () => {
  it("usa la fecha local aunque UTC ya esté en el día siguiente", () => {
    const context = buildTemporalContext(TZ, NOW);
    expect(context).toContain("(2026-10-07)");
    expect(context).toContain("Mañana es 2026-10-08");
  });
  it("renueva hoy y mañana después de medianoche local", () => {
    const context = buildTemporalContext(TZ, new Date("2026-10-08T05:00:00Z"));
    expect(context).toContain("(2026-10-08)");
    expect(context).toContain("Mañana es 2026-10-09");
  });
  it("maneja cambio de año", () => {
    expect(buildTemporalContext(TZ, new Date("2027-01-01T02:00:00Z")))
      .toContain("Mañana es 2027-01-01");
  });
  it("rechaza días pasados y fechas inexistentes", () => {
    expect(bookingDateError("2026-06-03", TZ, NOW)).toContain("Hoy es 2026-10-07");
    expect(bookingDateError("2026-02-30", TZ, NOW)).toContain("Fecha inválida");
    expect(bookingDateError("mañana", TZ, NOW)).toContain("Fecha inválida");
  });
  it("acepta hoy local y días futuros", () => {
    expect(bookingDateError("2026-10-07", TZ, NOW)).toBeNull();
    expect(bookingDateError("2026-10-08", TZ, NOW)).toBeNull();
  });
  it("rechaza horarios pasados, actuales, sin zona e inválidos", () => {
    for (const start of ["2026-06-03T15:00:00Z", NOW.toISOString(), "invalid", "2026-10-08T15:00:00"]) {
      expect(bookingStartError(start, NOW)).not.toBeNull();
    }
    expect(bookingStartError("2026-10-08T15:00:00Z", NOW)).toBeNull();
  });
});


describe("día de la semana en respuestas del bot", () => {
  const slots = ["2026-10-10T14:00:00.000Z"];
  it("corrige el caso real: jueves 10 de octubre a las 9am", () => {
    expect(correctReplyWeekdays("Tu cita es el jueves 10 de octubre a las 9am", slots, TZ))
      .toBe("Tu cita es el sábado 10 de octubre a las 9am");
  });
  it("corrige una fecha con año y formato WhatsApp", () => {
    expect(correctReplyWeekdays("📅 *Jueves*, 10 de octubre de 2026 a las 9am", slots, TZ))
      .toBe("📅 *sábado*, 10 de octubre de 2026 a las 9am");
  });
  it("preserva fechas sin evidencia y años diferentes", () => {
    expect(correctReplyWeekdays("jueves 8 de octubre", slots, TZ)).toBe("jueves 8 de octubre");
    expect(correctReplyWeekdays("jueves 10 de octubre de 2024", slots, TZ)).toBe("jueves 10 de octubre de 2024");
  });
  it("no adivina el año cuando hay slots de distintos años", () => {
    expect(correctReplyWeekdays("jueves 10 de octubre", [...slots, "2027-10-10T14:00:00Z"], TZ))
      .toBe("jueves 10 de octubre");
  });
});
