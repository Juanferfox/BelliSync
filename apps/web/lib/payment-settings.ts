import { cache } from "react";
import { db, tenantPaymentSettings } from "@vitalsync/db";
import { eq } from "drizzle-orm";

export type TenantPaymentSettings = typeof tenantPaymentSettings.$inferSelect;

export const getPaymentSettings = cache(
  async (tenantId: string): Promise<TenantPaymentSettings | null> => {
    const row = await db.query.tenantPaymentSettings.findFirst({
      where: eq(tenantPaymentSettings.tenantId, tenantId),
    });
    return row ?? null;
  },
);

/** ¿El tenant tiene Mercado Pago conectado (cuenta del negocio)? */
export function isMpConnected(s: TenantPaymentSettings | null): boolean {
  return !!s?.mpAccessToken && !!s?.mpUserId;
}
