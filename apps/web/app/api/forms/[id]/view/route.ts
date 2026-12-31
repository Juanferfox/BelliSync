import { NextResponse } from "next/server";
import { db, clientForms, clients } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";
import { requireMembership } from "@/lib/require-membership";
import { getSignedDownloadUrl } from "@/lib/storage-r2";

/**
 * Redirige a una URL firmada (1h) del PDF guardado en R2.
 * Validamos que el form pertenezca al tenant del usuario antes de servirlo.
 */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const member = await requireMembership();
  if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await ctx.params;
  const form = await db.query.clientForms.findFirst({
    where: and(eq(clientForms.id, id), eq(clientForms.tenantId, member.tenantId)),
    columns: { signatureUrl: true, clientId: true },
  });
  const client = form ? await db.query.clients.findFirst({ where: and(eq(clients.id, form.clientId), eq(clients.tenantId, member.tenantId)), columns: { id: true } }) : null;
  if (!client || !form?.signatureUrl || !form.signatureUrl.startsWith(`tenants/${member.tenantId}/forms/${form.clientId}/`)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const url = await getSignedDownloadUrl(form.signatureUrl, 300);
  return NextResponse.redirect(url, 302);
}
