import { describe, it, expect } from "vitest";
import { COUNTRIES, getPhoneCode, getCountryName, formatPhoneDisplay } from "@/lib/countries";

describe("COUNTRIES", () => {
  it("contains at least 20 entries", () => {
    expect(COUNTRIES.length).toBeGreaterThanOrEqual(20);
  });

  it("every entry has code, name, and phoneCode", () => {
    for (const c of COUNTRIES) {
      expect(c.code).toBeTruthy();
      expect(c.name).toBeTruthy();
      expect(c.phoneCode).toMatch(/^\+\d+/);
    }
  });

  it("codes are unique", () => {
    const codes = COUNTRIES.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe("getPhoneCode", () => {
  it("returns +57 for CO (Colombia)", () => {
    expect(getPhoneCode("CO")).toBe("+57");
  });

  it("returns +1 for US", () => {
    expect(getPhoneCode("US")).toBe("+1");
  });

  it("returns +52 for MX (Mexico)", () => {
    expect(getPhoneCode("MX")).toBe("+52");
  });

  it("returns +57 as fallback for unknown codes", () => {
    expect(getPhoneCode("XX")).toBe("+57");
  });

  it("returns +57 as fallback for empty string", () => {
    expect(getPhoneCode("")).toBe("+57");
  });
});

describe("getCountryName", () => {
  it("returns Colombia for CO", () => {
    expect(getCountryName("CO")).toBe("Colombia");
  });

  it("returns Estados Unidos for US", () => {
    expect(getCountryName("US")).toBe("Estados Unidos");
  });

  it("returns Colombia as fallback for unknown codes", () => {
    expect(getCountryName("ZZ")).toBe("Colombia");
  });
});

describe("formatPhoneDisplay", () => {
  it("antepone el indicativo a un número nacional", () => {
    expect(formatPhoneDisplay("3001234567", "CO")).toBe("+57 3001234567");
  });
  it("no duplica el indicativo de números creados por el bot", () => {
    expect(formatPhoneDisplay("573001234567", "CO")).toBe("+57 3001234567");
  });
  it("respeta números que ya vienen con +", () => {
    expect(formatPhoneDisplay("+57 300 000 0013", "CO")).toBe("+57 300 000 0013");
    expect(formatPhoneDisplay("+13319017041", "US")).toBe("+13319017041");
  });
  it("no recorta un número nacional corto que empieza igual que el indicativo", () => {
    expect(formatPhoneDisplay("5712345", "CO")).toBe("+57 5712345");
  });
});
