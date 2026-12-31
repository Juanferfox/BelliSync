// Algunos clientes prueban openid-configuration en la raíz. Servimos el mismo
// metadata del authorization server (better-auth) para máxima compatibilidad.
import { proxyAuthServerMetadata, discoveryCorsPreflight } from "@/lib/mcp/discovery-proxy";

export const GET = proxyAuthServerMetadata;
export const OPTIONS = discoveryCorsPreflight;
