import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import {
  parseYmdToDate,
  toYmd,
  formatTime,
  calcAge,
  calcAgeLabel,
} from "@/lib/date-utils";

describe("parseYmdToDate", () => {
  it("parses a valid YYYY-MM-DD string", () => {
    const d = parseYmdToDate("1994-03-15");
    expect(d).not.toBeNull();
    expect(d!.getFullYear()).toBe(1994);
    expect(d!.getMonth()).toBe(2); // 0-indexed
    expect(d!.getDate()).toBe(15);
  });

  it("returns null for empty string", () => {
    expect(parseYmdToDate("")).toBeNull();
  });

  it("returns null for null", () => {
    expect(parseYmdToDate(null)).toBeNull();
  });

  it("returns null for undefined", () => {
    expect(parseYmdToDate(undefined)).toBeNull();
  });

  it("returns null for invalid format", () => {
    expect(parseYmdToDate("not-a-date")).toBeNull();
  });
});

describe("toYmd", () => {
  it("serializes a Date to YYYY-MM-DD", () => {
    const d = new Date(1994, 2, 15); // March 15, 1994 local
    expect(toYmd(d)).toBe("1994-03-15");
  });

  it("pads month and day with zeros", () => {
    const d = new Date(2000, 0, 5); // Jan 5, 2000
    expect(toYmd(d)).toBe("2000-01-05");
  });

  it("returns empty string for null", () => {
    expect(toYmd(null)).toBe("");
  });

  it("is the inverse of parseYmdToDate", () => {
    const ymd = "2023-11-20";
    expect(toYmd(parseYmdToDate(ymd)!)).toBe(ymd);
  });
});

describe("formatTime", () => {
  it("formats a UTC ISO string to HH:MM in Bogotá (UTC-5)", () => {
    // 14:30 UTC = 09:30 Bogotá
    expect(formatTime("2024-06-01T14:30:00.000Z")).toBe("09:30");
  });

  it("handles midnight UTC (= 19:00 previous day in Bogotá)", () => {
    expect(formatTime("2024-06-01T00:00:00.000Z")).toBe("19:00");
  });

  it("pads hours and minutes with zeros", () => {
    // 05:03 UTC = 00:03 Bogotá
    expect(formatTime("2024-06-01T05:03:00.000Z")).toBe("00:03");
  });

  it("is deterministic (same output on repeated calls)", () => {
    const iso = "2024-06-01T15:00:00.000Z";
    expect(formatTime(iso)).toBe(formatTime(iso));
  });
});

describe("calcAge", () => {
  // El reloj se fija: sin esto los casos de cumpleaños dependen del día en que
  // se corran los tests y fallan solo en ciertas fechas.
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 7, 9, 10, 0, 0)); // 9 ago 2026, hora local
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns null for null dob", () => {
    expect(calcAge(null)).toBeNull();
  });

  it("no adelanta la edad el día antes del cumpleaños (bug de zona horaria)", () => {
    // "YYYY-MM-DD" parseado como UTC caía un día antes en Colombia (UTC-5) y
    // la edad subía 24 h antes de tiempo. Cumple el 10 de agosto: hoy tiene 29.
    expect(calcAge("1996-08-10")).toBe(29);
    // Y el mismo día del cumpleaños ya son 30.
    expect(calcAge("1996-08-09")).toBe(30);
  });

  it("calculates age correctly for a past birthday this year", () => {
    const today = new Date();
    // Born exactly 30 years ago today
    const born = new Date(today.getFullYear() - 30, today.getMonth(), today.getDate());
    const dob = toYmd(born);
    expect(calcAge(dob)).toBe(30);
  });

  it("does not count birthday until the actual day", () => {
    const today = new Date();
    // Born 30 years ago but birthday is tomorrow → still 29
    const born = new Date(today.getFullYear() - 30, today.getMonth(), today.getDate() + 1);
    const dob = toYmd(born);
    expect(calcAge(dob)).toBe(29);
  });

  it("handles birthday in a different month correctly", () => {
    const today = new Date();
    // Born 25 years ago, birthday was last month → already turned 25
    const born = new Date(today.getFullYear() - 25, today.getMonth() - 1, today.getDate());
    const dob = toYmd(born);
    expect(calcAge(dob)).toBe(25);
  });
});

describe("calcAgeLabel", () => {
  it("returns '—' for null", () => {
    expect(calcAgeLabel(null)).toBe("—");
  });

  it("returns a numeric string for a valid dob", () => {
    const today = new Date();
    const born = new Date(today.getFullYear() - 20, today.getMonth(), today.getDate());
    expect(calcAgeLabel(toYmd(born))).toBe("20");
  });
});

// ── Agenda 2.0: conversión UTC → hora local de la sede ────────────────────────
import { utcToLocalParts, addDaysYmd } from "@/lib/date-utils";

describe("utcToLocalParts", () => {
  it("convierte un instante UTC a día/minutos en Bogotá (UTC-5)", () => {
    // 2026-06-09 19:30 UTC = 14:30 en Bogotá
    const r = utcToLocalParts(new Date("2026-06-09T19:30:00Z"), "America/Bogota");
    expect(r.ymd).toBe("2026-06-09");
    expect(r.minutes).toBe(14 * 60 + 30);
  });

  it("maneja la medianoche exacta (algunos runtimes devuelven hora 24)", () => {
    const r = utcToLocalParts(new Date("2026-06-10T05:00:00Z"), "America/Bogota");
    expect(r.ymd).toBe("2026-06-10");
    expect(r.minutes).toBe(0);
  });

  it("ancla al día local correcto cuando el día UTC ya cambió", () => {
    // 2026-06-10 04:00 UTC = 2026-06-09 23:00 en Bogotá
    const r = utcToLocalParts(new Date("2026-06-10T04:00:00Z"), "America/Bogota");
    expect(r.ymd).toBe("2026-06-09");
    expect(r.minutes).toBe(23 * 60);
  });

  it("respeta DST en zonas que lo tienen (Madrid en junio = UTC+2)", () => {
    const r = utcToLocalParts(new Date("2026-06-09T12:00:00Z"), "Europe/Madrid");
    expect(r.minutes).toBe(14 * 60);
  });
});

describe("addDaysYmd", () => {
  it("suma días cruzando fin de mes", () => {
    expect(addDaysYmd("2026-05-31", 1)).toBe("2026-06-01");
  });

  it("suma días cruzando fin de año", () => {
    expect(addDaysYmd("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("resta días cruzando inicio de año", () => {
    expect(addDaysYmd("2026-01-01", -1)).toBe("2025-12-31");
  });

  it("maneja años bisiestos", () => {
    expect(addDaysYmd("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDaysYmd("2028-02-29", 1)).toBe("2028-03-01");
  });
});
