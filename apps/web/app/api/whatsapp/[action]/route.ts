import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requireMembership } from "@/lib/require-membership";

// Proxy server-side hacia el servicio de WhatsApp (WAHA o Evolution/wrapper).
// - Evita mixed-content (la app es https, el servicio http).
// - NO expone la apikey al navegador.
// - Exige sesión + membership en el tenant: un usuario solo puede operar la
//   instancia/sesión de SU tenant (el nombre se deriva del membership, nunca
//   del cliente).
//
// El motor se elige con WHATSAPP_PROVIDER (igual que el envío en
// packages/notifications): "waha" → API de WAHA; cualquier otro → Evolution.
// Así el QR que escanea el negocio vincula el número en el MISMO motor que
// luego envía recordatorios/confirmaciones/respuestas del bot.

const PROVIDER = (process.env.WHATSAPP_PROVIDER ?? "evolution").toLowerCase();
const IS_WAHA = PROVIDER === "waha";

const EVO_BASE = process.env.EVOLUTION_API_URL;
const EVO_KEY = process.env.EVOLUTION_API_KEY;

const WAHA_BASE = process.env.WAHA_API_URL;
const WAHA_KEY = process.env.WAHA_API_KEY;
// Webhook de n8n que recibe los mensajes entrantes (inbound del bot). Se
// inyecta al crear la sesión para que la recepción funcione sin pasos manuales.
const WAHA_WEBHOOK_URL = process.env.WAHA_WEBHOOK_URL;

// ── Evolution (legacy) ───────────────────────────────────────────────────────
async function forwardEvolution(path: string, method: "GET" | "DELETE"): Promise<NextResponse> {
  if (!EVO_BASE || !EVO_KEY) {
    return NextResponse.json({ error: "whatsapp_not_configured" }, { status: 503 });
  }
  try {
    const res = await fetch(`${EVO_BASE}${path}`, {
      method,
      headers: { apikey: EVO_KEY },
      cache: "no-store",
    });
    const body = await res.text();
    return new NextResponse(body, {
      status: res.status,
      headers: { "content-type": res.headers.get("content-type") ?? "application/json" },
    });
  } catch {
    return NextResponse.json({ error: "whatsapp_unreachable" }, { status: 502 });
  }
}

// ── WAHA ─────────────────────────────────────────────────────────────────────
function wahaHeaders(json = false): Record<string, string> {
  return {
    ...(WAHA_KEY ? { "X-Api-Key": WAHA_KEY } : {}),
    ...(json ? { "Content-Type": "application/json" } : {}),
  };
}

// El front espera { status: "close"|"connecting"|"open", hasQR, user }.
function mapWahaStatus(wahaStatus: string): "close" | "connecting" | "open" {
  if (wahaStatus === "WORKING") return "open";
  if (wahaStatus === "SCAN_QR_CODE" || wahaStatus === "STARTING") return "connecting";
  return "close";
}

async function wahaStatus(session: string): Promise<NextResponse> {
  if (!WAHA_BASE) return NextResponse.json({ error: "whatsapp_not_configured" }, { status: 503 });
  try {
    const res = await fetch(`${WAHA_BASE}/api/sessions/${session}`, {
      headers: wahaHeaders(),
      cache: "no-store",
    });
    // Sesión inexistente todavía → "close" (el front mostrará "Generar QR").
    if (res.status === 404) {
      return NextResponse.json({ status: "close", hasQR: false, user: null });
    }
    if (!res.ok) return NextResponse.json({ error: "whatsapp_unreachable" }, { status: 502 });
    const data = (await res.json()) as {
      status?: string;
      me?: { id?: string } | null;
    };
    const status = mapWahaStatus(data.status ?? "");
    return NextResponse.json({
      status,
      hasQR: data.status === "SCAN_QR_CODE",
      user: data.me?.id ?? null,
    });
  } catch {
    return NextResponse.json({ error: "whatsapp_unreachable" }, { status: 502 });
  }
}

async function wahaQr(session: string): Promise<NextResponse> {
  if (!WAHA_BASE) return NextResponse.json({ error: "whatsapp_not_configured" }, { status: 503 });
  try {
    const res = await fetch(`${WAHA_BASE}/api/${session}/auth/qr?format=image`, {
      headers: wahaHeaders(),
      cache: "no-store",
    });
    if (!res.ok) return NextResponse.json({ qr: null });
    const buf = Buffer.from(await res.arrayBuffer());
    const mime = res.headers.get("content-type") ?? "image/png";
    // El front renderiza <img src={qr}> → devolvemos un data URL.
    return NextResponse.json({ qr: `data:${mime};base64,${buf.toString("base64")}` });
  } catch {
    return NextResponse.json({ qr: null });
  }
}

// Crea la sesión si no existe (con webhook inbound) y la arranca. Idempotente.
async function wahaConnect(session: string): Promise<NextResponse> {
  if (!WAHA_BASE) return NextResponse.json({ error: "whatsapp_not_configured" }, { status: 503 });
  const config = WAHA_WEBHOOK_URL
    ? { webhooks: [{ url: WAHA_WEBHOOK_URL, events: ["message"] }] }
    : undefined;
  try {
    const exists = await fetch(`${WAHA_BASE}/api/sessions/${session}`, {
      headers: wahaHeaders(),
      cache: "no-store",
    });
    if (exists.status === 404) {
      // Crear + arrancar en un solo paso.
      await fetch(`${WAHA_BASE}/api/sessions`, {
        method: "POST",
        headers: wahaHeaders(true),
        body: JSON.stringify({ name: session, start: true, ...(config ? { config } : {}) }),
      });
    } else {
      // Ya existe: asegurar webhook actualizado y arrancar.
      if (config) {
        await fetch(`${WAHA_BASE}/api/sessions/${session}`, {
          method: "PUT",
          headers: wahaHeaders(true),
          body: JSON.stringify({ config }),
        }).catch(() => null);
      }
      await fetch(`${WAHA_BASE}/api/sessions/${session}/start`, {
        method: "POST",
        headers: wahaHeaders(true),
      }).catch(() => null);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "whatsapp_unreachable" }, { status: 502 });
  }
}

// Cierra sesión (desvincula el número) dejando la sesión lista para re-escanear.
async function wahaDisconnect(session: string): Promise<NextResponse> {
  if (!WAHA_BASE) return NextResponse.json({ error: "whatsapp_not_configured" }, { status: 503 });
  try {
    await fetch(`${WAHA_BASE}/api/sessions/${session}/logout`, {
      method: "POST",
      headers: wahaHeaders(true),
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "whatsapp_unreachable" }, { status: 502 });
  }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ action: string }> },
): Promise<NextResponse> {
  const { action } = await params;
  const member = await requireMembership();
  if (!member) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const name = member.tenantSlug;

  if (IS_WAHA) {
    if (action === "status") return wahaStatus(name);
    if (action === "qr") return wahaQr(name);
    if (action === "connect") return wahaConnect(name);
    return NextResponse.json({ error: "unknown_action" }, { status: 404 });
  }

  if (action === "status") return forwardEvolution(`/instance/${name}/status`, "GET");
  if (action === "qr") return forwardEvolution(`/instance/${name}/qr/base64`, "GET");
  if (action === "connect") return forwardEvolution(`/instance/${name}/connect`, "GET");
  return NextResponse.json({ error: "unknown_action" }, { status: 404 });
}

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ action: string }> },
): Promise<NextResponse> {
  const { action } = await params;
  const member = await requireMembership();
  if (!member) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const name = member.tenantSlug;

  // Acción destructiva (corta el WhatsApp del negocio): solo owner/admin.
  const canDisconnect = member.role === "owner" || member.role === "admin";

  if (IS_WAHA) {
    if (action === "connect") return wahaConnect(name);
    if (action === "disconnect") {
      if (!canDisconnect) return NextResponse.json({ error: "forbidden" }, { status: 403 });
      return wahaDisconnect(name);
    }
    return NextResponse.json({ error: "unknown_action" }, { status: 404 });
  }

  if (action === "connect") return forwardEvolution(`/instance/${name}/connect`, "GET");
  if (action === "disconnect") {
    if (!canDisconnect) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    return forwardEvolution(`/instance/${name}`, "DELETE");
  }
  return NextResponse.json({ error: "unknown_action" }, { status: 404 });
}
