"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { db, tenantSubscriptions } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { requireMembership } from "@/lib/require-membership";
import { auth } from "@/lib/auth";
import { createMpSubscription, cancelMpSubscription } from "@vitalsync/payments/mercadopago-subscriptions";
import { hasActiveAccess, isValidPlan } from "@/lib/billing/subscription-rules";

export async function upgradePlan(
  plan: string,
  _fd: FormData,
): Promise<{ redirectUrl: string } | { error: string }> {
  const member = await requireMembership();
  if (!member) return { error: "No autorizado" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Solo el dueño o un admin puede cambiar el plan." };
  if (!isValidPlan(plan)) return { error: "Plan inválido" };

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.email) return { error: "Sesión expirada. Vuelve a iniciar sesión." };

  const sub = await db.query.tenantSubscriptions.findFirst({
    where: eq(tenantSubscriptions.tenantId, member.tenantId),
  });
  if (
    sub &&
    sub.plan === plan &&
    sub.status === "active" &&
    sub.mpPreapprovalId &&
    !sub.cancelAtPeriodEnd &&
    hasActiveAccess(sub)
  ) {
    return { error: "Ya tienes este plan activo." };
  }

  let result: Awaited<ReturnType<typeof createMpSubscription>>;
  try {
    result = await createMpSubscription({
      plan,
      payerEmail: session.user.email,
      reason: `BelliSync plan ${plan}`,
      backUrl: `${process.env.NEXT_PUBLIC_APP_URL}/settings/billing`,
      externalReference: `${member.tenantId}:${plan}`,
    });
  } catch {
    return { error: "No pudimos conectar con Mercado Pago. Intenta de nuevo." };
  }
  if ("error" in result) return { error: result.error };

  // IMPORTANTE: aquí NO guardamos la preapproval ni cambiamos plan/estado.
  // El webhook la vincula (vía external_reference) cuando MP la autoriza y,
  // si había otra vigente (cambio de plan), cancela la anterior. Así un
  // checkout abandonado no pisa la suscripción que sí está cobrando.
  return { redirectUrl: result.initPoint };
}

export async function cancelSubscription(): Promise<{ ok: true } | { error: string }> {
  const member = await requireMembership();
  if (!member) return { error: "No autorizado" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Solo el dueño o un admin puede cancelar." };

  const sub = await db.query.tenantSubscriptions.findFirst({
    where: eq(tenantSubscriptions.tenantId, member.tenantId),
  });
  if (!sub?.mpPreapprovalId) return { error: "No tienes una suscripción de pago activa." };

  const ok = await cancelMpSubscription(sub.mpPreapprovalId);
  if (!ok) return { error: "Mercado Pago no confirmó la cancelación. Intenta de nuevo en unos minutos." };

  // Conserva el acceso hasta el fin del periodo pagado; no se renueva.
  await db
    .update(tenantSubscriptions)
    .set({ cancelAtPeriodEnd: true })
    .where(eq(tenantSubscriptions.id, sub.id));

  revalidatePath("/settings/billing");
  return { ok: true };
}
