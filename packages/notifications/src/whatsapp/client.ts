import { db, notificationLog, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";

async function logDelivery(
  tenantId: string,
  bookingId: string | undefined,
  channel: string,
  templateName: string,
  recipient: string,
  status: string,
  response?: unknown,
) {
  await db.insert(notificationLog).values({
    tenantId,
    bookingId: bookingId ?? null,
    channel,
    templateName,
    recipient,
    status,
    gatewayResponse: response ? (response as Record<string, unknown>) : undefined,
  });
}

// Códigos de marcación por país ISO. Alineado con apps/web/lib/countries.ts.
const DIAL_CODES: Record<string, string> = {
  CO: "57", US: "1", MX: "52", AR: "54", CL: "56", PE: "51", EC: "593",
  VE: "58", BR: "55", PA: "507", CR: "506", GT: "502", HN: "504",
  SV: "503", NI: "505", DO: "1", BO: "591", PY: "595", UY: "598",
  ES: "34", CA: "1",
};

/**
 * Normaliza un teléfono a dígitos en formato internacional (sin +) que espera
 * WAHA/Evolution. Usa el `countryCode` ISO del cliente para anteponer el
 * indicativo cuando el número viene en formato nacional. Por defecto CO, para
 * mantener compatibilidad con los datos y llamadores existentes.
 * Ejemplos:
 *   "+57 300 1234567"        → "573001234567" (ya internacional, lleva +)
 *   "3001234567"   (CO)      → "573001234567"
 *   "3319017041"   (US)      → "13319017041"
 *   "+13319017041"           → "13319017041"
 *   "13319017041"  (US)      → "13319017041" (ya trae indicativo)
 */
function normalisePhone(raw: string, countryCode?: string): string {
  const hasPlus = raw.trim().startsWith("+");
  const digits = raw.replace(/\D/g, "");
  if (hasPlus) return digits; // ya viene en E.164
  const dial = DIAL_CODES[(countryCode ?? "CO").toUpperCase()] ?? "57";
  // Ya trae el indicativo (número nacional + código sin +): evita duplicarlo.
  if (digits.startsWith(dial) && digits.length > 10) return digits;
  return `${dial}${digits}`;
}

/**
 * Construye el chatId que espera WAHA a partir del destinatario.
 * - Número plano → "<numero>@c.us".
 * - JID con dominio: el engine GOWS usa direccionamiento LID. Hay que responder
 *   al MISMO chatId recibido: un "@lid" reescrito a "@c.us" lo rechaza GOWS
 *   ("no LID found"). Solo "@s.whatsapp.net" (número real) se normaliza a @c.us.
 *   "@lid", "@c.us", "@g.us" se devuelven tal cual.
 */
function buildWahaChatId(to: string, countryCode?: string): string {
  if (to.includes("@")) {
    const [id, domain] = to.split("@");
    if (domain === "s.whatsapp.net") return `${(id ?? "").replace(/\D/g, "")}@c.us`;
    return to;
  }
  return `${normalisePhone(to, countryCode)}@c.us`;
}

/**
 * Envía un texto por WAHA (WhatsApp HTTP API, self-hosted).
 * Misma semántica de logging que la ruta Evolution. Se activa cuando
 * WHATSAPP_PROVIDER=waha. Requiere:
 *   WAHA_API_URL   – ej. http://localhost:3000
 *   WAHA_API_KEY   – API key (header X-Api-Key); opcional si la instancia no la exige
 *   WAHA_SESSION   – opcional; si no, usa la sesión = slug del tenant
 */
async function sendViaWaha(
  tenantId: string,
  to: string,
  text: string,
  templateName: string,
  bookingId: string | undefined,
  session: string,
  countryCode?: string,
): Promise<void> {
  const baseUrl = process.env.WAHA_API_URL;
  const apiKey = process.env.WAHA_API_KEY;

  if (!baseUrl) {
    await logDelivery(tenantId, bookingId, "whatsapp", templateName, to, "skipped", {
      reason: "WAHA_API_URL not set",
    });
    return;
  }

  const chatId = buildWahaChatId(to, countryCode);
  const wahaSession = process.env.WAHA_SESSION || session || "default";

  try {
    const response = await fetch(`${baseUrl}/api/sendText`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { "X-Api-Key": apiKey } : {}),
      },
      body: JSON.stringify({ session: wahaSession, chatId, text }),
    });

    const data = await response.json().catch(() => ({}));

    await logDelivery(
      tenantId,
      bookingId,
      "whatsapp",
      templateName,
      chatId,
      response.ok ? "sent" : "failed",
      data,
    );
  } catch (error) {
    await logDelivery(tenantId, bookingId, "whatsapp", templateName, chatId, "failed", {
      error: String(error),
    });
  }
}

/**
 * Send a plain-text WhatsApp message through a self-hosted Evolution API instance.
 *
 * Requires env vars:
 *   EVOLUTION_API_URL      – e.g. http://localhost:3000
 *   EVOLUTION_API_KEY      – global API key
 *   EVOLUTION_INSTANCE     – instance name (e.g. vitalsync)
 */
export async function sendWhatsAppText(
  tenantId: string,
  to: string,
  text: string,
  templateName: string,
  bookingId?: string,
  instanceOverride?: string,
  countryCode?: string,
): Promise<void> {
  const baseUrl = process.env.EVOLUTION_API_URL;
  const apiKey = process.env.EVOLUTION_API_KEY;

  // Prefer caller-supplied instance (avoids a DB round-trip and RLS ambiguity).
  // Fall back to querying the tenant slug, then the env var.
  let instance = instanceOverride;
  if (!instance) {
    const tenant = await db.query.tenants.findFirst({
      where: eq(tenants.id, tenantId),
      columns: { slug: true },
    }).catch(() => null);
    instance = tenant?.slug ?? process.env.EVOLUTION_INSTANCE ?? "vitalsync";
  }

  // ── Ruteo por proveedor ────────────────────────────────────────────────────
  // WHATSAPP_PROVIDER=waha conmuta el motor de envío a WAHA sin tocar a ningún
  // caller (recordatorios, agente, confirmaciones). Default = evolution.
  // `instance` (slug del tenant) se reutiliza como nombre de sesión WAHA.
  if ((process.env.WHATSAPP_PROVIDER ?? "evolution").toLowerCase() === "waha") {
    await sendViaWaha(tenantId, to, text, templateName, bookingId, instance, countryCode);
    return;
  }

  if (!baseUrl || !apiKey) {
    await logDelivery(tenantId, bookingId, "whatsapp", templateName, to, "skipped", {
      reason: "EVOLUTION_API_URL or EVOLUTION_API_KEY not set",
    });
    return;
  }

  // If `to` already contains @ (full JID like @lid or @s.whatsapp.net), use as-is.
  // Otherwise normalise as a plain phone number.
  const number = to.includes("@") ? to : normalisePhone(to, countryCode);

  try {
    const response = await fetch(`${baseUrl}/message/sendText/${instance}`, {
      method: "POST",
      headers: {
        apikey: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ number, text }),
    });

    const data = await response.json().catch(() => ({}));

    await logDelivery(
      tenantId,
      bookingId,
      "whatsapp",
      templateName,
      number,
      response.ok ? "sent" : "failed",
      data,
    );
  } catch (error) {
    await logDelivery(tenantId, bookingId, "whatsapp", templateName, number, "failed", {
      error: String(error),
    });
  }
}

/**
 * Envía una imagen (por URL) con caption opcional. WAHA: /api/sendImage;
 * Evolution: /message/sendMedia. Misma semántica de logging que sendWhatsAppText.
 */
export async function sendWhatsAppImage(
  tenantId: string,
  to: string,
  imageUrl: string,
  caption: string,
  templateName: string,
  countryCode?: string,
): Promise<void> {
  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    columns: { slug: true },
  }).catch(() => null);
  const instance = tenant?.slug ?? process.env.EVOLUTION_INSTANCE ?? "vitalsync";
  const waha = (process.env.WHATSAPP_PROVIDER ?? "evolution").toLowerCase() === "waha";
  const baseUrl = waha ? process.env.WAHA_API_URL : process.env.EVOLUTION_API_URL;
  const apiKey = waha ? process.env.WAHA_API_KEY : process.env.EVOLUTION_API_KEY;

  if (!baseUrl || (!waha && !apiKey)) {
    await logDelivery(tenantId, undefined, "whatsapp", templateName, to, "skipped", {
      reason: "WhatsApp provider env not set",
    });
    return;
  }

  try {
    let response: Response;
    let recipient: string;
    if (waha) {
      recipient = buildWahaChatId(to, countryCode);
      response = await fetch(`${baseUrl}/api/sendImage`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(apiKey ? { "X-Api-Key": apiKey } : {}) },
        body: JSON.stringify({
          session: process.env.WAHA_SESSION || instance,
          chatId: recipient,
          file: { url: imageUrl },
          caption,
        }),
      });
    } else {
      recipient = to.includes("@") ? to : normalisePhone(to, countryCode);
      response = await fetch(`${baseUrl}/message/sendMedia/${instance}`, {
        method: "POST",
        headers: { apikey: apiKey!, "Content-Type": "application/json" },
        body: JSON.stringify({ number: recipient, mediatype: "image", media: imageUrl, caption }),
      });
    }
    const data = await response.json().catch(() => ({}));
    await logDelivery(tenantId, undefined, "whatsapp", templateName, recipient, response.ok ? "sent" : "failed", data);
  } catch (error) {
    await logDelivery(tenantId, undefined, "whatsapp", templateName, to, "failed", { error: String(error) });
  }
}

export async function sendWhatsAppTemplate(
  tenantId: string,
  to: string,
  templateName: string,
  params: Record<string, string>,
  bookingId?: string,
): Promise<void> {
  const token = process.env.META_WA_TOKEN;
  const phoneId = process.env.META_WA_PHONE_ID;

  if (!token || !phoneId) {
    await logDelivery(tenantId, bookingId, "whatsapp", templateName, to, "failed", {
      error: "WhatsApp not configured",
    });
    return;
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/v21.0/${phoneId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to,
          type: "template",
          template: {
            name: templateName,
            language: { code: "es_CO" },
            components: [
              {
                type: "body",
                // Each value in `params` becomes a positional {{N}} placeholder.
                parameters: Object.values(params).map((value) => ({
                  type: "text",
                  text: value,
                })),
              },
            ],
          },
        }),
      },
    );

    const data = await response.json();

    if (response.ok) {
      await logDelivery(tenantId, bookingId, "whatsapp", templateName, to, "sent", data);
    } else {
      await logDelivery(tenantId, bookingId, "whatsapp", templateName, to, "failed", data);
    }
  } catch (error) {
    await logDelivery(tenantId, bookingId, "whatsapp", templateName, to, "failed", error);
  }
}
