import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { db, memberships } from "@vitalsync/db";
import { auth } from "@/lib/auth";

/**
 * En el callback OAuth (dominio raíz) exige que el navegador tenga la sesión
 * del MISMO usuario que inició el flujo y que siga siendo owner/admin del
 * tenant. Evita que un enlace OAuth iniciado por otro termine vinculando una
 * cuenta ajena.
 */
export async function callbackUserIsTenantAdmin(userId: string, tenantId: string): Promise<boolean> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user || session.user.id !== userId) return false;
  const m = await db.query.memberships.findFirst({
    where: and(eq(memberships.tenantId, tenantId), eq(memberships.userId, userId)),
    columns: { role: true },
  });
  return !!m && ["owner", "admin"].includes(m.role);
}
