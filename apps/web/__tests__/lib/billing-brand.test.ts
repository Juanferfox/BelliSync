import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSubscription: vi.fn().mockResolvedValue({ initPoint: "https://checkout.example" }),
}));

vi.mock("next/headers", () => ({ headers: vi.fn().mockResolvedValue({}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@vitalsync/db", () => ({
  db: { query: { tenantSubscriptions: { findFirst: vi.fn().mockResolvedValue(null) } } },
  tenantSubscriptions: { tenantId: "tenant_id" },
}));
vi.mock("drizzle-orm", () => ({ eq: vi.fn() }));
vi.mock("@/lib/require-membership", () => ({
  requireMembership: vi.fn().mockResolvedValue({ role: "owner", tenantId: "tenant-1" }),
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: vi.fn().mockResolvedValue({ user: { email: "owner@example.com" } }) } },
}));
vi.mock("@vitalsync/payments/mercadopago-subscriptions", () => ({
  createMpSubscription: mocks.createSubscription,
  cancelMpSubscription: vi.fn(),
}));

import { upgradePlan } from "@/app/(tenant)/settings/billing/actions";

describe("checkout de suscripción", () => {
  it("envía a Mercado Pago el nombre visible BelliSync y el plan solicitado", async () => {
    const result = await upgradePlan("plus", new FormData());
    expect(result).toEqual({ redirectUrl: "https://checkout.example" });
    expect(mocks.createSubscription).toHaveBeenCalledWith(expect.objectContaining({
      plan: "plus",
      reason: "BelliSync plan plus",
      payerEmail: "owner@example.com",
      externalReference: "tenant-1:plus",
    }));
  });
});
