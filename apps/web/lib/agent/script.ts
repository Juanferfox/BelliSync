/**
 * Capa de guion estático — atajo de 0 tokens SOLO para el saludo inicial y la
 * captura del nombre. Todo lo sustantivo (servicios, categorías, agendamiento,
 * ubicación) lo maneja la IA, que entiende lenguaje natural y selección por
 * número O por nombre.
 *
 * Antes esta capa también interceptaba "1"/"2"/"3" y re-mostraba un menú de
 * categorías propio. Eso chocaba con el flujo de la IA: cuando la IA mostraba
 * las categorías y el cliente respondía "1", el guion lo secuestraba y volvía a
 * imprimir el menú (loop). Por eso ahora solo saluda + pide nombre.
 */

import { db, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";

const GREETING_RE =
  /^(hola|holi|buenas|buenos días|buenos dias|buen día|buen dia|hey|hi|hello|good morning|saludos|ola|qué tal|que tal|qué hay|que hay|buen(os)? (días|dia|día|tardes|tardes|noches))\b/i;

function normalise(text: string) {
  return text.toLowerCase().trim().replace(/[¿?!¡.,]/g, "");
}

function buildGreeting(tenantName: string, botName: string) {
  return [
    `¡Hola! 👋 Soy ${botName}, el asistente de *${tenantName}*.`,
    ``,
    `Cuéntame, ¿con quién tengo el gusto de hablar? 😊`,
  ].join("\n");
}

async function fetchTenantName(tenantId: string) {
  const t = await db.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    columns: { name: true },
  });
  return t?.name ?? "nuestro negocio";
}

export interface ScriptResult {
  reply: string;
  newIntent: string;
  /** true → la IA también debe procesar este turno (contexto de booking/preguntas) */
  passToAI?: boolean;
}

/**
 * Intenta responder con el guion estático. Solo cubre el saludo inicial (pidiendo
 * el nombre). Devuelve null para todo lo demás → la IA toma el control.
 */
export async function tryScript(
  text: string,
  tenantId: string,
  lastIntent: string | null,
  botName = "VitalBot",
): Promise<ScriptResult | null> {
  const norm = normalise(text);

  // Esperando el nombre → directo a la IA (que lo captura y continúa).
  if (lastIntent === "AWAITING_NAME") return null;

  // Saludo inicial (o primer mensaje de la conversación) → pedir nombre.
  if (GREETING_RE.test(norm) || !lastIntent || lastIntent === "START") {
    const name = await fetchTenantName(tenantId);
    return { reply: buildGreeting(name, botName), newIntent: "AWAITING_NAME" };
  }

  // Todo lo demás → IA (servicios, categorías, agendamiento, ubicación).
  return null;
}
