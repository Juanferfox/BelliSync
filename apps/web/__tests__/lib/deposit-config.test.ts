import { describe, expect, it } from "vitest";
import {
  buildPaymentInstructions,
  depositRequired,
  readDepositConfig,
} from "@/lib/agent/deposit-config";

const base = {
  enabled: true, amount: 30000, bankName: "Bancolombia", accountType: "ahorros",
  accountNumber: "123-456", accountHolder: "Spa SAS", key: "@spa", qrUrl: "", notifyPhones: [],
};

describe("deposit-config", () => {
  it("limita los avisos a 2 números y limpia caracteres", () => {
    const c = readDepositConfig({ botDeposit: { ...base, notifyPhones: ["+57 300-1", "573002", "573003"] } });
    expect(c.notifyPhones).toEqual(["573001", "573002"]);
  });

  it("solo exige abono con activo, monto > 0 y medio de pago", () => {
    expect(depositRequired(readDepositConfig({ botDeposit: base }))).toBe(true);
    expect(depositRequired(readDepositConfig({ botDeposit: { ...base, enabled: false } }))).toBe(false);
    expect(depositRequired(readDepositConfig({ botDeposit: { ...base, amount: 0 } }))).toBe(false);
    expect(depositRequired(readDepositConfig({ botDeposit: { ...base, accountNumber: "", key: "", qrUrl: "" } }))).toBe(false);
  });

  it("sin configuración no exige abono", () => {
    expect(depositRequired(readDepositConfig(null))).toBe(false);
  });

  it("las instrucciones incluyen cuenta, llave y mención del QR", () => {
    const c = readDepositConfig({ botDeposit: { ...base, qrUrl: "https://x/qr.png" } });
    const t = buildPaymentInstructions(c, "$ 30.000");
    expect(t).toContain("123-456");
    expect(t).toContain("@spa");
    expect(t).toContain("$ 30.000");
    expect(t).toContain("QR");
  });
});
