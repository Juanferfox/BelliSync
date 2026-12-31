import { NextResponse } from "next/server";
import { getLandingPayload } from "@/lib/landing";

/**
 * Endpoint PÚBLICO del catálogo (landing standalone).
 *
 *   GET /api/public/landing/<slug>
 *
 * Devuelve únicamente datos públicos (ver lib/landing.ts). No requiere auth.
 * Solo responde si el negocio publicó su landing (enabled = true); de lo
 * contrario 404, sin revelar si el tenant existe.
 *
 * CORS abierto: es un catálogo público pensado para incrustarse desde
 * cualquier dominio del cliente. Solo expone lectura (GET).
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS(): Promise<NextResponse> {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  const { slug } = await ctx.params;

  let payload: Awaited<ReturnType<typeof getLandingPayload>>;
  try {
    payload = await getLandingPayload(slug);
  } catch {
    return NextResponse.json(
      { error: "internal_error" },
      { status: 500, headers: CORS_HEADERS },
    );
  }

  if (!payload) {
    return NextResponse.json(
      { error: "not_found" },
      { status: 404, headers: CORS_HEADERS },
    );
  }

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      // Cache en CDN 60s, sirve stale mientras revalida → cambios casi en vivo
      // sin martillar la DB en cada visita.
      "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=120",
    },
  });
}
