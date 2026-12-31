export function calculateCommission(
  priceCents: number,
  commissionRate: number,
): number {
  return Math.round(priceCents * (commissionRate / 100));
}
