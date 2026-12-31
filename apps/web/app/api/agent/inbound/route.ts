import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { withTenantContext, agentConversations, agentMessages } from "@vitalsync/db";
import { and, eq, desc, ne, inArray } from "drizzle-orm";
import { getTransport, sendWhatsAppText, sendWhatsAppImage } from "@vitalsync/notifications";
import { readDepositConfig, depositRequired } from "@/lib/agent/deposit-config";
import { tenantDefaultCountry } from "@/lib/tenant-country";
import { checkAgentToken } from "@/lib/agent/auth";
import { resolveTenantByInstance, normaliseJid } from "@/lib/agent/resolve-tenant";
import { getTenantCurrency } from "@/lib/money";
import { runBrain, type OutboundMessage } from "@/lib/agent/brain";
import { tryScript } from "@/lib/agent/script";
import type Anthropic from "@anthropic-ai/sdk";

const HUMAN_PAUSE_HOURS = Number(process.env.AGENT_HUMAN_PAUSE_HOURS ?? "2");
const HISTORY_MESSAGES = 40; // mensajes a reconstruir (incluye bloques de tool)

type PersistedMsg = {
  role: string;
  content: string | null;
  toolPayload: unknown;
};

// Reconstruye el historial de Anthropic desde las filas persistidas.
// - role=user      → { role:'user', content: texto }
// - role=assistant → usa toolPayload (bloques) si existe, si no el texto
// - role=tool      → { role:'user', content: bloques tool_result }
// - role=human/system → se omiten (no van al contexto de la IA)
// Garantiza que el array empiece en un mensaje 'user' de texto plano para
// no dejar tool_result huérfanos tras el truncado.
function buildPriorMessages(rows: PersistedMsg[]): Anthropic.MessageParam[] {
  const out: Anthropic.MessageParam[] = [];
  for (const r of rows) {
    if (r.role === "user") {
      out.push({ role: "user", content: r.content ?? "" });
    } else if (r.role === "assistant") {
      if (r.toolPayload && Array.isArray(r.toolPayload)) {
        out.push({ role: "assistant", content: r.toolPayload as Anthropic.ContentBlockParam[] });
      } else {
        out.push({ role: "assistant", content: r.content ?? "" });
      }
    } else if (r.role === "tool") {
      if (r.toolPayload && Array.isArray(r.toolPayload)) {
        out.push({ role: "user", content: r.toolPayload as Anthropic.ContentBlockParam[] });
      }
    }
    // human / system: omitidos
  }
  // Recortar el inicio hasta el primer 'user' con contenido de texto (string)
  // para evitar arrancar con tool_result huérfano.
  while (out.length > 0) {
    const first = out[0]!;
    if (first.role === "user" && typeof first.content === "string") break;
    out.shift();
  }
  return out;
}

type DepositState = { requested: boolean; receiptUrl: string | null; hasReceipt: boolean };

// Estado del abono derivado de filas role=system (toolName deposit_*), en orden:
// requested → receipt → consumed. No lo puede falsificar el cliente.
async function loadDepositState(
  sdb: Parameters<Parameters<typeof withTenantContext>[1]>[0],
  tenantId: string,
  conversationId: string,
): Promise<DepositState> {
  const rows = await sdb
    .select({ toolName: agentMessages.toolName, toolPayload: agentMessages.toolPayload })
    .from(agentMessages)
    .where(
      and(
        eq(agentMessages.conversationId, conversationId),
        eq(agentMessages.tenantId, tenantId),
        eq(agentMessages.role, "system"),
        inArray(agentMessages.toolName, ["deposit_requested", "deposit_receipt", "deposit_consumed"]),
      ),
    )
    .orderBy(agentMessages.createdAt);
  const st: DepositState = { requested: false, receiptUrl: null, hasReceipt: false };
  for (const r of rows) {
    if (r.toolName === "deposit_requested") {
      st.requested = true; st.hasReceipt = false; st.receiptUrl = null;
    } else if (r.toolName === "deposit_receipt" && st.requested) {
      st.hasReceipt = true;
      st.receiptUrl = ((r.toolPayload as { mediaUrl?: string } | null)?.mediaUrl) ?? null;
    } else if (r.toolName === "deposit_consumed") {
      st.requested = false; st.hasReceipt = false; st.receiptUrl = null;
    }
  }
  return st;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!checkAgentToken(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body?.instance || !body?.phone) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const tenant = await resolveTenantByInstance(String(body.instance));
  if (!tenant) return NextResponse.json({ error: "tenant_not_found" }, { status: 404 });

  const phone = normaliseJid(String(body.phone));
  const fromMe = Boolean(body.fromMe);
  let text: string = String(body.text ?? "").trim();
  const externalId: string | undefined = body.externalId ?? undefined;
  // Media (n8n debe reenviar hasMedia/mediaUrl/mediaType desde WAHA). Solo se
  // acepta la URL como comprobante; el cliente no puede declararla en el texto.
  const mediaUrl: string | null =
    body.hasMedia && typeof body.mediaUrl === "string" && /^https?:\/\//.test(body.mediaUrl)
      ? body.mediaUrl
      : null;
  const mediaType = String(body.mediaType ?? "");
  const isImage = !!mediaUrl && (mediaType === "" || mediaType.startsWith("image/"));

  // Ignore empty messages (status updates, reactions, etc.)
  if (!fromMe && !text && !isImage) return NextResponse.json({ ok: true });

  let pendingReply: { to: string; text: string; tokensIn?: number; tokensOut?: number; model?: string } | null = null;
  let pendingOutbound: OutboundMessage[] = [];

  await withTenantContext(tenant.id, async (sdb) => {
    // 1. Find or create active conversation
    let [conv] = await sdb
      .select()
      .from(agentConversations)
      .where(and(eq(agentConversations.tenantId, tenant.id), eq(agentConversations.phone, phone)))
      .orderBy(desc(agentConversations.createdAt))
      .limit(1);

    if (!conv) {
      [conv] = await sdb
        .insert(agentConversations)
        .values({ tenantId: tenant.id, phone, channel: "whatsapp", mode: "bot" })
        .returning();
    }

    // 2. Mensaje fromMe = enviado desde el número del negocio. Puede ser:
    //    (a) el dueño/recepción escribiéndole al cliente → intervención humana
    //        → pausamos el bot para no interrumpir la conversación.
    //    (b) el ECO de la propia respuesta del bot, que WAHA reenvía cuando el
    //        webhook está suscrito a `message.any`. NO debe pausar al bot.
    //    Distinguimos: si el texto coincide con el último mensaje del asistente
    //    enviado hace menos de 2 min, es eco → lo ignoramos.
    if (fromMe) {
      const [lastBot] = await sdb
        .select({ content: agentMessages.content, createdAt: agentMessages.createdAt })
        .from(agentMessages)
        .where(
          and(
            eq(agentMessages.conversationId, conv!.id),
            eq(agentMessages.tenantId, tenant.id),
            eq(agentMessages.role, "assistant"),
          ),
        )
        .orderBy(desc(agentMessages.createdAt))
        .limit(1);

      const isBotEcho =
        text.length > 0 &&
        lastBot != null &&
        (lastBot.content ?? "").trim() === text &&
        Date.now() - new Date(lastBot.createdAt as unknown as string).getTime() < 120_000;

      if (isBotEcho) return; // eco del propio bot → no pausar

      const until = new Date(Date.now() + HUMAN_PAUSE_HOURS * 3_600_000);
      await sdb
        .update(agentConversations)
        .set({ mode: "human", humanPausedUntil: until, lastMessageAt: new Date() })
        .where(eq(agentConversations.id, conv!.id));
      await sdb
        .insert(agentMessages)
        .values({ tenantId: tenant.id, conversationId: conv!.id, role: "human", content: text, externalId })
        .onConflictDoNothing();
      return;
    }

    // Imagen sin texto: marcador legible para la IA.
    const depositCfg = readDepositConfig(tenant.settings as Record<string, unknown> | null);
    const depositOn = depositRequired(depositCfg);
    let userText = text;

    // 3. Persist client message — ON CONFLICT DO NOTHING garantiza atomicidad
    //    ante el mismo externalId llegando dos veces (n8n doble-disparo, retries).
    //    Si el insert no ocurre (conflicto), el mensaje ya fue procesado → salir.
    const [inserted] = await sdb
      .insert(agentMessages)
      .values({
        tenantId: tenant.id,
        conversationId: conv!.id,
        role: "user",
        content: isImage ? (text ? `📎 [imagen] ${text}` : "📎 [imagen]") : text,
        externalId,
      })
      .onConflictDoNothing()
      .returning({ id: agentMessages.id });

    if (!inserted) return; // ya procesado

    // 4. Bot paused by human intervention → stay silent
    const isPaused =
      conv!.mode === "human" &&
      conv!.humanPausedUntil != null &&
      conv!.humanPausedUntil > new Date();
    if (isPaused) return;

    // 4b. Comprobante: una imagen cuenta como comprobante solo si el bot ya
    //     pidió el abono en esta conversación (estado server-side).
    let depState = await loadDepositState(sdb, tenant.id, conv!.id);
    if (isImage) {
      if (depositOn && depState.requested && !depState.hasReceipt) {
        await sdb.insert(agentMessages).values({
          tenantId: tenant.id,
          conversationId: conv!.id,
          role: "system",
          toolName: "deposit_receipt",
          toolPayload: { mediaUrl },
          content: "Comprobante de abono recibido",
          createdAt: new Date(),
        });
        depState = { ...depState, hasReceipt: true, receiptUrl: mediaUrl };
        userText = text ? `[COMPROBANTE_RECIBIDO] ${text}` : "[COMPROBANTE_RECIBIDO]";
      } else {
        userText = text ? `[El cliente envió una imagen] ${text}` : "[El cliente envió una imagen]";
      }
    }

    // 5. Cargar historial completo (incluye bloques de tool) para que los UUID
    //    de turnos previos sobrevivan. Excluimos el mensaje recién insertado.
    const recent = await sdb
      .select({
        role: agentMessages.role,
        content: agentMessages.content,
        toolPayload: agentMessages.toolPayload,
        createdAt: agentMessages.createdAt,
      })
      .from(agentMessages)
      .where(
        and(
          eq(agentMessages.conversationId, conv!.id),
          eq(agentMessages.tenantId, tenant.id),
          ne(agentMessages.role, "system"),
        ),
      )
      .orderBy(desc(agentMessages.createdAt))
      .limit(HISTORY_MESSAGES);

    const priorMessages = buildPriorMessages(recent.reverse().slice(0, -1));

    // Nombre personalizado del asistente (configurable por el negocio).
    const botName =
      ((tenant.settings as Record<string, unknown> | null)?.botName as string | undefined)?.trim() ||
      "VitalBot";
    // Moneda del negocio (COP/USD) para formatear precios correctamente.
    const currency = getTenantCurrency(tenant.settings as Record<string, unknown> | null);

    // 6. Intentar guion estático primero (0 tokens)
    const scripted = isImage ? null : await tryScript(text, tenant.id, conv!.lastIntent ?? null, botName);

    if (scripted && !scripted.passToAI) {
      // Respuesta completamente estática — persiste solo el mensaje del asistente
      await sdb.insert(agentMessages).values({
        tenantId: tenant.id,
        conversationId: conv!.id,
        role: "assistant",
        content: scripted.reply,
        aiModel: null,
        tokensIn: 0,
        tokensOut: 0,
      });
      await sdb
        .update(agentConversations)
        .set({ mode: "bot", lastMessageAt: new Date(), lastIntent: scripted.newIntent })
        .where(eq(agentConversations.id, conv!.id));

      pendingReply = { to: phone, text: scripted.reply };
      return;
    }

    // 7. Run AI brain (pregunta específica o flujo de agendamiento)
    const { reply, tokensIn, tokensOut, model, newMessages, outbound, events } = await runBrain({
      tenantId: tenant.id,
      tenantName: tenant.name,
      tz: "America/Bogota",
      botName,
      currency,
      clientPhone: phone,
      priorMessages,
      userMessage: userText,
      deposit: depositCfg,
      depositState: depState,
    });

    // 8. Persistir cada mensaje nuevo del turno (assistant tool_use, tool_result, texto final).
    const baseTs = Date.now();
    for (let i = 0; i < newMessages.length; i++) {
      const m = newMessages[i]!;
      const isAssistant = m.role === "assistant";
      let textContent: string | null = null;
      if (typeof m.content === "string") {
        textContent = m.content;
      } else if (Array.isArray(m.content)) {
        const t = m.content.find((b) => (b as { type?: string }).type === "text") as
          | { text?: string } | undefined;
        textContent = t?.text ?? null;
      }
      await sdb.insert(agentMessages).values({
        tenantId: tenant.id,
        conversationId: conv!.id,
        role: isAssistant ? "assistant" : "tool",
        content: textContent,
        toolPayload: m.content as unknown as Record<string, unknown>,
        createdAt: new Date(baseTs + i),
        aiModel: i === newMessages.length - 1 ? model : null,
        tokensIn: i === newMessages.length - 1 ? tokensIn : null,
        tokensOut: i === newMessages.length - 1 ? tokensOut : null,
      });
    }

    // Eventos de abono (filas system, fuera del historial de la IA).
    const evBase = Date.now() + newMessages.length + 1;
    if (events.depositRequested) {
      await sdb.insert(agentMessages).values({
        tenantId: tenant.id, conversationId: conv!.id, role: "system",
        toolName: "deposit_requested", content: "Datos de pago enviados", createdAt: new Date(evBase),
      });
    }
    if (events.depositConsumed) {
      await sdb.insert(agentMessages).values({
        tenantId: tenant.id, conversationId: conv!.id, role: "system",
        toolName: "deposit_consumed", content: "Cita creada con el abono", createdAt: new Date(evBase + 1),
      });
    }

    await sdb
      .update(agentConversations)
      .set({ mode: "bot", lastMessageAt: new Date(), lastIntent: "AI" })
      .where(eq(agentConversations.id, conv!.id));

    pendingOutbound = outbound;
    pendingReply = { to: phone, text: reply, tokensIn, tokensOut, model };
  });

  // Send outside transaction to avoid nested pool connections.
  // Cast explícito: TS estrecha pendingReply a `never` porque solo se asigna
  // dentro del closure de withTenantContext (no visible al CFA externo).
  const reply = pendingReply as { to: string; text: string } | null;
  if (reply) {
    await getTransport().send(tenant.id, reply.to, reply.text);
  }

  // Mensajes extra: QR al cliente y avisos de cita a los números del negocio.
  const country = tenantDefaultCountry(tenant.settings as Record<string, unknown> | null);
  for (const m of pendingOutbound as OutboundMessage[]) {
    try {
      if (m.staff) {
        await sendWhatsAppText(tenant.id, m.to, m.text, "booking_staff_notice", undefined, tenant.slug, country);
        if (m.imageUrl) {
          await sendWhatsAppImage(tenant.id, m.to, m.imageUrl, "Comprobante de abono", "booking_staff_notice", country);
        }
      } else if (m.imageUrl) {
        await getTransport().sendImage(tenant.id, m.to, m.imageUrl, m.text);
      } else {
        await getTransport().send(tenant.id, m.to, m.text);
      }
    } catch (err) {
      console.error("[agent] outbound failed:", err);
    }
  }

  return NextResponse.json({ ok: true });
}
