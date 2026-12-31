import { getTenantContext } from "@/lib/tenant";
import { db, memberships, users } from "@vitalsync/db";
import { eq, and } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export async function requireMembership(): Promise<{
  tenantId: string;
  tenantSlug: string;
  userId: string;
  role: string;
} | null> {
  const ctx = await getTenantContext();
  if (!ctx) return null;

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) return null;

  const membership = await db.query.memberships.findFirst({
    where: and(
      eq(memberships.tenantId, ctx.tenantId),
      eq(memberships.userId, session.user.id),
    ),
  });

  if (!membership) return null;

  return {
    tenantId: ctx.tenantId,
    tenantSlug: ctx.tenantSlug,
    userId: session.user.id,
    role: membership.role,
  };
}

/**
 * Para SERVER ACTIONS del panel: membresía + suscripción activa (trial
 * vigente o plan pagado). Las páginas ya redirigen a facturación, pero una
 * action se puede invocar directamente por POST; sin esto un tenant con el
 * trial vencido seguía operando. No usar en facturación (debe poder pagar).
 */
export async function requireActiveMembership(): ReturnType<typeof requireMembership> {
  const member = await requireMembership();
  if (!member) return null;
  const { getTenantSubscription, hasActiveAccess } = await import("@/lib/subscription");
  const sub = await getTenantSubscription(member.tenantId);
  if (!hasActiveAccess(sub)) return null;
  return member;
}
