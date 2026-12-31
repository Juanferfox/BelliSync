import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export function isSuperAdminEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const list = (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

/** Returns the user if they're a super-admin, otherwise null. */
export async function getSuperAdmin() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;
  if (!isSuperAdminEmail(session.user.email)) return null;
  return session.user;
}
