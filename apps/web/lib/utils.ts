import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatMoney } from "@/lib/money";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formatea un monto en COP (pesos enteros). Atajo de `formatMoney(amount, "COP")`.
 * Para multi-moneda, usa `formatMoney(amount, currency)` con la moneda del tenant.
 * Example: formatCOP(99000) → "$ 99.000"
 */
export function formatCOP(amount: number): string {
  return formatMoney(amount, "COP");
}

/**
 * Casts a server action that returns a value to the `(FormData) => Promise<void>` type
 * expected by <form action={…}>. The return value is still produced at runtime but
 * React discards it, so this cast is safe for Server Component forms.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function va<T extends (...args: any[]) => Promise<unknown>>(fn: T): (...args: Parameters<T>) => Promise<void> {
  return fn as unknown as (...args: Parameters<T>) => Promise<void>;
}
