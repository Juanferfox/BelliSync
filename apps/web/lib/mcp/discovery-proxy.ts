// Helper compartido: hace proxy del metadata OAuth de better-auth
// (servido en /api/auth/.well-known/oauth-authorization-server) hacia las rutas
// de descubrimiento que distintos clientes MCP esperan (raíz y path-aware).

const UPSTREAM = `${process.env.BETTER_AUTH_URL ?? "http://localhost:3000"}/api/auth/.well-known/oauth-authorization-server`;

export async function proxyAuthServerMetadata(): Promise<Response> {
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

export function discoveryCorsPreflight(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
