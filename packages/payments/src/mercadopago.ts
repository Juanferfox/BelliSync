// Mercado Pago wrapper (sandbox)
const MP_API = "https://api.mercadopago.com";

export async function createMercadoPagoPreference(params: {
  title: string;
  unitPrice: number;
  quantity: number;
  externalReference: string;
}): Promise<{ initPoint: string; preferenceId: string } | { error: string }> {
  const token = process.env.MP_ACCESS_TOKEN;

  if (!token) {
    return { error: "Mercado Pago not configured" };
  }

  const res = await fetch(`${MP_API}/checkout/preferences`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      items: [
        {
          title: params.title,
          unit_price: params.unitPrice,
          quantity: params.quantity,
          currency_id: "COP",
        },
      ],
      external_reference: params.externalReference,
      back_urls: { success: "", failure: "", pending: "" },
    }),
  });

  const data = (await res.json()) as {
    id?: string;
    init_point?: string;
  };

  if (!res.ok) return { error: "Mercado Pago API error" };
  return { initPoint: data.init_point ?? "", preferenceId: data.id ?? "" };
}
