import "server-only";
import { db, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { getTenantCurrency, formatMoney, type CurrencyCode } from "@/lib/money";

/**
 * Helper para server components: devuelve la moneda del tenant y un formateador
 * `money(n)` ligado a ella. Úsalo en lugar de `formatCOP` para que las vistas
 * respeten la moneda elegida (COP/USD).
 */
export async function getTenantMoney(
  tenantId: string,
): Promise<{ currency: CurrencyCode; money: (amount: number) => string }> {
  const t = await db.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    columns: { settings: true },
  });
  const currency = getTenantCurrency(t?.settings as Record<string, unknown> | null);
  return { currency, money: (amount: number) => formatMoney(amount, currency) };
}
