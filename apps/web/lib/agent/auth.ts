import "server-only";
import crypto from "node:crypto";

/** Token compartido con n8n. Comparación en tiempo constante. */
export function checkAgentToken(req: Request): boolean {
  const expected = process.env.AGENT_SERVICE_TOKEN;
  if (!expected) return false;
  const got = req.headers.get("x-agent-token");
  if (!got) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
