import "server-only";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { MCP_RESOURCE_URL } from "@/lib/auth";

// Fuente única de verdad en lib/auth.ts (también usado por validAudiences).
export { MCP_RESOURCE_URL };

const BASE = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
// Issuer del OAuth provider de better-auth (vive bajo /api/auth) y su JWKS.
const MCP_ISSUER = `${BASE}/api/auth`;
const JWKS = createRemoteJWKSet(new URL(`${BASE}/api/auth/jwks`));

/**
 * verifyToken para `withMcpAuth`. Verifica el JWT (EdDSA) emitido por el OAuth
 * provider contra el JWKS público, validando issuer y audience. Devuelve AuthInfo
 * con el userId en `extra`, o undefined si el token es inválido.
 *
 * Verificamos directamente con `jose` (no con el resource-client del plugin, que
 * resultó inestable: "no token payload"). Estándar, local y sin estado.
 */
export async function verifyMcpToken(
  _req: Request,
  bearerToken?: string,
): Promise<AuthInfo | undefined> {
  if (!bearerToken) return undefined;

  try {
    const { payload } = await jwtVerify(bearerToken, JWKS, {
      issuer: MCP_ISSUER,
      audience: MCP_RESOURCE_URL,
    });

    const userId = typeof payload.sub === "string" ? payload.sub : undefined;
    if (!userId) return undefined;

    const scope = (payload as { scope?: unknown }).scope;
    const scopes = typeof scope === "string" ? scope.split(" ") : [];

    return {
      token: bearerToken,
      clientId: typeof payload.azp === "string" ? payload.azp : "",
      scopes,
      expiresAt: typeof payload.exp === "number" ? payload.exp : undefined,
      extra: { userId },
    };
  } catch (err) {
    console.error("[mcp] token verification failed:", err);
    return undefined;
  }
}
