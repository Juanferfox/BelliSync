import "server-only";
import { db, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";

// Evolution instance name = tenant.slug. NEVER trust client-supplied tenant identity.
export async function resolveTenantByInstance(instance: string) {
  const t = await db.query.tenants.findFirst({
    where: eq(tenants.slug, instance),
    columns: { id: true, slug: true, name: true, settings: true },
  });
  return t ?? null;
}

// "573001234567@s.whatsapp.net" → "573001234567@s.whatsapp.net" (full JID preserved for reply)
// "73964386799845@lid"         → "73964386799845@lid" (privacy JID preserved as-is)
// Strips only whitespace/device suffix (:49) before @
export function normaliseJid(jid: string): string {
  return jid.replace(/:[0-9]+(@)/, "$1").trim();
}
