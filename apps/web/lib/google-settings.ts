import { cache } from "react";
import { db, tenantGoogleSettings } from "@vitalsync/db";
import { eq } from "drizzle-orm";

export type TenantGoogleSettings = typeof tenantGoogleSettings.$inferSelect;

export const getGoogleSettings = cache(
  async (tenantId: string): Promise<TenantGoogleSettings | null> => {
    const row = await db.query.tenantGoogleSettings.findFirst({
      where: eq(tenantGoogleSettings.tenantId, tenantId),
    });
    return row ?? null;
  },
);

/** ¿El tenant tiene Drive conectado y con token válido? */
export function isDriveConnected(s: TenantGoogleSettings | null): boolean {
  return !!s?.accessToken && !!s?.refreshToken && !!s?.googleEmail;
}
