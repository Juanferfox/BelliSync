const MP_API = "https://api.mercadopago.com";

// Montos en COP (enteros, sin centavos). Fuente única de verdad para precios.
export const PLAN_AMOUNTS: Record<string, number> = {
  starter: 79900,
  plus: 159900,
  extra: 299900,
};

export async function createMpSubscription(params: {
  plan: string;
  payerEmail: string;
  reason: string;
  backUrl: string;
  /** Referencia que MP devuelve en el webhook — usamos "tenantId:plan". */
  externalReference: string;
}): Promise<{ initPoint: string; subscriptionId: string; preapprovalId: string } | { error: string }> {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return { error: "Los pagos con Mercado Pago aún no están configurados. Escríbenos para activarlo." };

  const amount = PLAN_AMOUNTS[params.plan];
  if (!amount) return { error: "Plan inválido" };

  const res = await fetch(`${MP_API}/preapproval`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      reason: params.reason,
      external_reference: params.externalReference,
      auto_recurring: {
        frequency: 1,
        frequency_type: "months",
        transaction_amount: amount,
        currency_id: "COP",
      },
      payer_email: params.payerEmail,
      back_url: params.backUrl,
      status: "pending",
    }),
  });

  const data = (await res.json().catch(() => ({}))) as { id?: string; init_point?: string; message?: string };
  if (!res.ok || !data.init_point) {
    console.error("[mp] create preapproval failed", res.status, data.message);
    return { error: "No pudimos iniciar el pago con Mercado Pago. Intenta de nuevo." };
  }
  return { initPoint: data.init_point ?? "", subscriptionId: data.id ?? "", preapprovalId: data.id ?? "" };
}

export type MpPreapproval = {
  id: string;
  /** authorized | pending | paused | cancelled */
  status: string;
  externalReference: string;
};

/** Consulta el estado real de una preapproval. Es la fuente autoritativa. */
export async function getMpPreapproval(
  preapprovalId: string,
): Promise<MpPreapproval | null> {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return null;

  const res = await fetch(`${MP_API}/preapproval/${preapprovalId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    id?: string;
    status?: string;
    external_reference?: string;
  };
  return {
    id: data.id ?? preapprovalId,
    status: data.status ?? "pending",
    externalReference: data.external_reference ?? "",
  };
}

export type MpAuthorizedPayment = {
  id: string;
  /** processed | scheduled | recycling | etc. */
  status: string;
  /** approved | rejected | pending */
  paymentStatus: string;
  preapprovalId: string;
  /** Fecha del cobro (debit_date o date_created), ISO. */
  chargedAt: string | null;
};

/** Consulta un pago autorizado de suscripción y devuelve su preapproval. */
export async function getMpAuthorizedPayment(
  authorizedPaymentId: string,
): Promise<MpAuthorizedPayment | null> {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return null;

  const res = await fetch(`${MP_API}/authorized_payments/${authorizedPaymentId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    id?: string;
    status?: string;
    payment?: { status?: string };
    preapproval_id?: string;
    debit_date?: string;
    date_created?: string;
  };
  return {
    id: data.id ?? authorizedPaymentId,
    status: data.status ?? "",
    paymentStatus: data.payment?.status ?? "",
    preapprovalId: data.preapproval_id ?? "",
    chargedAt: data.debit_date ?? data.date_created ?? null,
  };
}

/** Cancela la preapproval en MP. Devuelve true solo si MP confirmó. */
export async function cancelMpSubscription(preapprovalId: string): Promise<boolean> {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return false;

  try {
    const res = await fetch(`${MP_API}/preapproval/${preapprovalId}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled" }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
