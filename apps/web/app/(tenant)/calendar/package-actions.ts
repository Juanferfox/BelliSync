"use server";

import { requireActiveMembership } from "@/lib/require-membership";
import { listBookablePackageSessions, type BookablePackageSession } from "@/lib/booking/package-sessions";

export async function fetchClientPackageSessions(clientId: string): Promise<{ sessions: BookablePackageSession[] } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "No autorizado" };
  return { sessions: await listBookablePackageSessions(member.tenantId, clientId) };
}
