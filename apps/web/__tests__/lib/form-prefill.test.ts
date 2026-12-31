import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prefillValues, withPrefill } from "@/lib/form-prefill";
import type { FormSchemaV2 } from "@/lib/form-schema";

const schema: FormSchemaV2 = {
  version: 2,
  sections: [
    {
      id: "p",
      title: "Paciente",
      fields: [
        { key: "nombre", label: "Nombre", type: "text", prefill: "client.name" },
        { key: "documento", label: "Documento", type: "text", prefill: "client.document" },
        { key: "nacimiento", label: "Nacimiento", type: "date", prefill: "client.dob" },
        { key: "edad", label: "Edad", type: "number", prefill: "client.age" },
        { key: "telefono", label: "Teléfono", type: "phone", prefill: "client.phone" },
        { key: "correo", label: "Correo", type: "email", prefill: "client.email" },
        { key: "direccion", label: "Dirección", type: "text", prefill: "client.address" },
        { key: "valoracion", label: "Valoración", type: "date", prefill: "today" },
        // Sin `prefill`: el sistema no puede saberlo.
        { key: "eps", label: "EPS", type: "text" },
      ],
    },
  ],
};

const client = {
  name: "Magdalena Correa",
  documentId: "1037389601",
  dob: "1996-08-10",
  phone: "3104548890",
  email: "mag@example.com",
  address: "Col 20D #7640",
};

describe("prefillValues", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 7, 9, 10, 0, 0)); // 9 ago 2026
  });
  afterEach(() => vi.useRealTimers());

  it("trae los datos que ya conocemos del cliente", () => {
    const v = prefillValues(schema, client);
    expect(v.nombre).toBe("Magdalena Correa");
    expect(v.documento).toBe("1037389601");
    expect(v.telefono).toBe("3104548890");
    expect(v.correo).toBe("mag@example.com");
    expect(v.direccion).toBe("Col 20D #7640");
    expect(v.nacimiento).toBe("1996-08-10");
  });

  it("deriva la edad de la fecha de nacimiento", () => {
    // Cumple el 10 de agosto y hoy es 9 → todavía 29.
    expect(prefillValues(schema, client).edad).toBe(29);
  });

  it("usa la fecha de hoy para la valoración", () => {
    expect(prefillValues(schema, client).valoracion).toBe("2026-08-09");
  });

  it("no inventa campos que el sistema no conoce", () => {
    expect(prefillValues(schema, client)).not.toHaveProperty("eps");
  });

  it("omite los datos que faltan en vez de poner vacíos", () => {
    const v = prefillValues(schema, { name: "Solo Nombre" });
    expect(v.nombre).toBe("Solo Nombre");
    expect(v).not.toHaveProperty("documento");
    expect(v).not.toHaveProperty("edad");
  });

  it("ignora valores en blanco del cliente", () => {
    const v = prefillValues(schema, { name: "  ", documentId: "" });
    expect(v).not.toHaveProperty("nombre");
    expect(v).not.toHaveProperty("documento");
  });
});

describe("withPrefill", () => {
  it("rellena solo los huecos", () => {
    const merged = withPrefill({ nombre: "" }, { nombre: "Magdalena", documento: "123" });
    expect(merged.nombre).toBe("Magdalena");
    expect(merged.documento).toBe("123");
  });

  it("nunca pisa lo que alguien ya escribió", () => {
    // El nombre en la historia puede diferir a propósito del de la ficha.
    const merged = withPrefill({ nombre: "Nombre corregido" }, { nombre: "Magdalena" });
    expect(merged.nombre).toBe("Nombre corregido");
  });

  it("conserva campos guardados que no tienen precarga", () => {
    const merged = withPrefill({ eps: "Sura" }, { nombre: "Magdalena" });
    expect(merged.eps).toBe("Sura");
    expect(merged.nombre).toBe("Magdalena");
  });

  it("respeta un cero o un false ya guardados", () => {
    const merged = withPrefill({ edad: 0, autoriza: false }, { edad: 29 });
    expect(merged.edad).toBe(0);
    expect(merged.autoriza).toBe(false);
  });
});
