"use client";

import { createContext, useContext, useCallback, type ReactNode } from "react";
import { formatMoney, type CurrencyCode } from "@/lib/money";

/**
 * Moneda del tenant disponible para client components. Permite formatear montos
 * con la moneda del negocio (COP/USD) sin pasarla por props en cada nivel.
 * Sin provider (admin/marketing) cae a COP.
 */
const CurrencyCtx = createContext<CurrencyCode>("COP");

export function CurrencyProvider({
  currency,
  children,
}: {
  currency: CurrencyCode;
  children: ReactNode;
}) {
  return <CurrencyCtx.Provider value={currency}>{children}</CurrencyCtx.Provider>;
}

export function useCurrency(): CurrencyCode {
  return useContext(CurrencyCtx);
}

/** Devuelve un formateador de dinero ligado a la moneda del tenant. */
export function useMoney(): (amount: number) => string {
  const currency = useContext(CurrencyCtx);
  return useCallback((amount: number) => formatMoney(amount, currency), [currency]);
}
