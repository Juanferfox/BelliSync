import { describe, it, expect, beforeAll } from "vitest";
import { signOAuthState, verifyOAuthState } from "@/lib/oauth-state";

const T = "99263569-c171-4318-a657-b707cd46c2b1";

describe("state OAuth firmado", () => {
  beforeAll(() => {
    process.env.BETTER_AUTH_SECRET = "test-secret-para-oauth";
  });

  it("verifica un state válido y devuelve tenant y usuario", () => {
    const s = signOAuthState({ kind: "mp", tenantId: T, userId: "u1" });
    expect(verifyOAuthState(s, "mp")).toMatchObject({ tenantId: T, userId: "u1", kind: "mp" });
  });

  it("rechaza el formato viejo (tenantId en claro)", () => {
    expect(verifyOAuthState(T, "mp")).toBeNull();
    expect(verifyOAuthState(`cal:${T}:staff1`, "gcal")).toBeNull();
  });

  it("rechaza un state alterado (otro tenant con la firma original)", () => {
    const s = signOAuthState({ kind: "mp", tenantId: T, userId: "u1" });
    const [data, sig] = s.split(".");
    const forged = JSON.parse(Buffer.from(data!, "base64url").toString());
    forged.tenantId = "00000000-0000-4000-8000-000000000000";
    const forgedData = Buffer.from(JSON.stringify(forged)).toString("base64url");
    expect(verifyOAuthState(`${forgedData}.${sig}`, "mp")).toBeNull();
  });

  it("rechaza otro tipo de flujo y un state vencido", () => {
    const now = Date.now();
    const s = signOAuthState({ kind: "gdrive", tenantId: T, userId: "u1" }, now);
    expect(verifyOAuthState(s, "mp", now)).toBeNull();
    expect(verifyOAuthState(s, "gdrive", now + 16 * 60_000)).toBeNull();
    const cal = signOAuthState({ kind: "gcal", tenantId: T, userId: "u1", staffId: "s1" }, now);
    expect(verifyOAuthState(cal, "gcal", now + 30 * 60_000)).toMatchObject({ staffId: "s1" });
  });
});
