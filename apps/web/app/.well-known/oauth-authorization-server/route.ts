// Discovery en la raíz del origen. El cliente MCP de ChatGPT suele pedir el
// metadata aquí en lugar de la ruta path-aware (/.../api/auth).
import { proxyAuthServerMetadata, discoveryCorsPreflight } from "@/lib/mcp/discovery-proxy";

export const GET = proxyAuthServerMetadata;
export const OPTIONS = discoveryCorsPreflight;
