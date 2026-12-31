// RFC 8414: cuando el issuer tiene path (/api/auth), algunos clientes (incl.
// ChatGPT) buscan el metadata en {origin}/.well-known/oauth-authorization-server{path}.
// better-auth lo sirve en /api/auth/.well-known/oauth-authorization-server; aquí
// hacemos proxy de ese JSON para máxima compatibilidad de descubrimiento.

const UPSTREAM = `${process.env.BETTER_AUTH_URL ?? "http://localhost:3000"}/api/auth/.well-known/oauth-authorization-server`;

export async function GET() {
  const res = await fetch(UPSTREAM, { headers: { accept: "application/json" } });
  const body = await res.text();
  return new Response(body, {
    status: res.status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
