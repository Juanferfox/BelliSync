"use server";

import { db, memberships, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

const SUPER_ADMIN_EMAILS = (process.env.SUPER_ADMIN_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim())
  .filter(Boolean);

/**
 * Returns the destination after sign-in:
 * - "__admin__" for super admins
 * - the tenant slug for regular users
 * - null if no tenant found
 */
export async function getMyTenantSlug(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;

  if (SUPER_ADMIN_EMAILS.includes(session.user.email)) return "__admin__";

  const membership = await db.query.memberships.findFirst({
    where: eq(memberships.userId, session.user.id),
    columns: { tenantId: true },
  });
  if (!membership) return null;

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.id, membership.tenantId),
    columns: { slug: true },
  });

  return tenant?.slug ?? null;
}
