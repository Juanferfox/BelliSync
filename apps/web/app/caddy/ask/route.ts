import { NextResponse } from "next/server";
import { db, tenantDomains } from "@vitalsync/db";
import { eq, and, isNotNull } from "drizzle-orm";

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const domain = searchParams.get("domain");

  if (!domain) {
    return NextResponse.json({ error: "Missing domain" }, { status: 400 });
  }

  const row = await db.query.tenantDomains.findFirst({
    where: and(eq(tenantDomains.host, domain), isNotNull(tenantDomains.verifiedAt)),
    columns: { id: true },
  });

  if (!row) {
    return NextResponse.json(null, { status: 404 });
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
