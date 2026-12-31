"use server";

import dns from "node:dns/promises";
import { revalidatePath } from "next/cache";
import { db, tenantDomains } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { getTenantSubscription } from "@/lib/subscription";

export async function addCustomDomain(fd: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return; // Forbidden

  // Dominio personalizado = beneficio exclusivo del plan Extra.
  const sub = await getTenantSubscription(ctx.tenantId);
  if (sub?.plan !== "extra") return { error: "Disponible solo en el plan Extra" };

  const clean = (fd.get("host") as string | null ?? "").toLowerCase().trim();
  if (!clean.includes(".")) return { error: "Invalid domain" };

  await db.insert(tenantDomains).values({
    tenantId: ctx.tenantId,
    host: clean,
  });

  revalidatePath("/settings/domain");
}

export async function verifyDomain(
  domainId: string,
): Promise<{ error: string } | void> {
  const member = await requireActiveMembership();
  if (!member) return;
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return; // Forbidden

  // Verify the domain belongs to this tenant before touching it
  const domain = await db.query.tenantDomains.findFirst({
    where: and(eq(tenantDomains.id, domainId), eq(tenantDomains.tenantId, ctx.tenantId)),
    columns: { id: true, host: true },
  });
  if (!domain) return;

  // DNS lookup to confirm CNAME → cname.vitalsyncapp.cloud
  const cnames = await dns.resolveCname(domain.host).catch(() => [] as string[]);
  if (!cnames.some((c) => c.includes("vitalsyncapp.cloud"))) {
    return {
      error:
        "CNAME no verificado. Asegúrate de apuntar tu dominio a cname.vitalsyncapp.cloud",
    };
  }

  await db
    .update(tenantDomains)
    .set({ verifiedAt: new Date() })
    .where(and(eq(tenantDomains.id, domainId), eq(tenantDomains.tenantId, ctx.tenantId)));

  revalidatePath("/settings/domain");
}

export async function deleteDomain(domainId: string): Promise<void> {
  const member = await requireActiveMembership();
  if (!member) return;
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return; // Forbidden

  await db
    .delete(tenantDomains)
    .where(and(eq(tenantDomains.id, domainId), eq(tenantDomains.tenantId, ctx.tenantId)));

  revalidatePath("/settings/domain");
}
