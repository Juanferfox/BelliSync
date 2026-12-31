// Wompi API wrapper (sandbox)
const WOMPI_API = "https://sandbox.wompi.co/v1";

export async function createWompiPayment(params: {
  amountCents: number;
  currency: string;
  reference: string;
  redirectUrl: string;
}): Promise<{ redirectUrl: string; wompiId: string } | { error: string }> {
  const pubKey = process.env.WOMPI_PUBLIC_KEY;
  const privKey = process.env.WOMPI_PRIVATE_KEY;

  if (!pubKey || !privKey) {
    return { error: "Wompi not configured" };
  }

  const res = await fetch(`${WOMPI_API}/transactions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${privKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount_in_cents: params.amountCents,
      currency: params.currency,
      reference: params.reference,
      redirect_url: params.redirectUrl,
      payment_method: { type: "NEQUI" },
    }),
  });

  const data = (await res.json()) as {
    data?: { id: string; redirect_url?: string };
  };

  if (!res.ok) return { error: "Wompi API error" };
  return {
    redirectUrl: data.data?.redirect_url ?? params.redirectUrl,
    wompiId: data.data?.id ?? "",
  };
}
