import { protectedResourceHandler, metadataCorsOptionsRequestHandler } from "mcp-handler";
import { MCP_RESOURCE_URL } from "@/lib/mcp/auth";

// El issuer del OAuth provider de better-auth vive bajo /api/auth (no la raíz).
// Debe coincidir con el "issuer" de /api/auth/.well-known/oauth-authorization-server.
const authServerUrl = `${process.env.BETTER_AUTH_URL ?? "http://localhost:3000"}/api/auth`;

// RFC 9728: anuncia el authorization server y el identificador del recurso (MCP).
export const GET = protectedResourceHandler({
  authServerUrls: [authServerUrl],
  resourceUrl: MCP_RESOURCE_URL,
});

export const OPTIONS = metadataCorsOptionsRequestHandler();
