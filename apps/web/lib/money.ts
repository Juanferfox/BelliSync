/**
 * Capa única de dinero (multi-moneda).
 *
 * El proyecto se comercializa en Colombia (COP) y Estados Unidos (USD). En vez
 * de asumir una moneda, el formateo depende de los DECIMALES de cada una:
 *
 *   - COP: 0 decimales → el entero almacenado YA está en pesos enteros.
 *   - USD: 2 decimales → el entero almacenado está en centavos.
 *
 * Regla general: el valor mostrado = `amountMinor / 10^decimales(moneda)`.
 * Así, las columnas `*Cents` se interpretan como "unidad mínima de la moneda
 * del tenant": para COP eso es el peso; para USD, el centavo.
 *
 * IMPORTANTE: esto unifica los dos formateadores que existían y que NO
 * coincidían (`formatCOP` no dividía; el `COP` de reportes dividía entre 100,
 * lo que mostraba los montos 100× más pequeños en COP). Ahora todo pasa por
 * `formatMoney`.
 */

export type CurrencyCode = "COP" | "USD";

export const SUPPORTED_CURRENCIES: { code: CurrencyCode; label: string }[] = [
  { code: "COP", label: "Peso colombiano (COP)" },
  { code: "USD", label: "Dólar estadounidense (USD)" },
];

export const CURRENCY_DECIMALS: Record<CurrencyCode, number> = {
  COP: 0,
  USD: 2,
};

const CURRENCY_LOCALE: Record<CurrencyCode, string> = {
  COP: "es-CO",
  USD: "en-US",
};

/** Normaliza cualquier string a una moneda soportada (default COP). */
export function normalizeCurrency(value: string | null | undefined): CurrencyCode {
  return value === "USD" ? "USD" : "COP";
}

/** Moneda del negocio a partir de `tenants.settings`. Default COP. */
export function getTenantCurrency(
  settings: Record<string, unknown> | null | undefined,
): CurrencyCode {
  return normalizeCurrency(typeof settings?.currency === "string" ? (settings.currency as string) : null);
}

/**
 * Formatea un monto guardado en la unidad mínima de la moneda.
 * @param amountMinor entero (pesos para COP, centavos para USD)
 * @param currency moneda del tenant (default COP)
 */
export function formatMoney(
  amountMinor: number,
  currency: CurrencyCode = "COP",
): string {
  const decimals = CURRENCY_DECIMALS[currency] ?? 0;
  const value = amountMinor / 10 ** decimals;
  return new Intl.NumberFormat(CURRENCY_LOCALE[currency], {
    style: "currency",
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}
