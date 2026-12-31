import { NextRequest, NextResponse } from "next/server";
import { db, tenantDomains } from "@vitalsync/db";
import { and, eq, isNotNull } from "drizzle-orm";

// Caddy on-demand TLS ask endpoint.
// Caddy calls GET /_caddy/ask?domain=<host> before issuing a certificate.
// 200 → cert allowed. Any non-200 → cert denied.
// Intentionally unauthenticated: Caddy calls this server-to-server;
// it exposes no sensitive data (just yes/no per host).
export async function GET(request: NextRequest): Promise<NextResponse> {
  const domain = request.nextUrl.searchParams.get("domain");

  if (!domain) {
    return new NextResponse("missing domain param", { status: 400 });
  }

  const normalized = domain.toLowerCase().trim();

  // Deny wildcard or localhost requests
  if (normalized.includes("*") || normalized === "localhost") {
    return new NextResponse("not authorized", { status: 404 });
  }

  const row = await db.query.tenantDomains.findFirst({
    where: and(
      eq(tenantDomains.host, normalized),
      isNotNull(tenantDomains.verifiedAt),
    ),
    columns: { id: true },
  });

  if (!row) {
    return new NextResponse("not authorized", { status: 404 });
  }

  return new NextResponse("ok", { status: 200 });
}
