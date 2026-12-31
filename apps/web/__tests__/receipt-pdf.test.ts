import { describe, it, expect } from "vitest";
import { renderReceiptPdf } from "@/lib/receipt-pdf";
import type { ReceiptData } from "@/lib/receipt-data";

const data: ReceiptData = {
  businessName: "Spa Demo",
  clientName: "María Gómez",
  clientEmail: "maria@example.com",
  folio: "a1b2c3d4",
  date: "17 de julio de 2026",
  items: [
    { name: "Bronceado natural", qty: 1, totalCents: 120000 },
    { name: "Crema post-sol 200ml", qty: 2, totalCents: 60000 },
    { name: "Venta personalizada", qty: 1, totalCents: 15000 },
  ],
  totalCents: 195000,
  method: "Efectivo",
  currency: "COP",
};

describe("renderReceiptPdf", () => {
  it("genera un PDF válido", async () => {
    const buf = await renderReceiptPdf(data);
    expect(buf.length).toBeGreaterThan(1000);
    // Cabecera mágica de PDF
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("funciona sin cliente (venta de mostrador)", async () => {
    const buf = await renderReceiptPdf({ ...data, clientName: null, clientEmail: null });
    expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
