import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import {
  listActiveServices,
  listActiveCategories,
  listServicesTool,
  listCategoriesTool,
} from "./tools/list-services";
import { listActiveLocations, listLocationsTool } from "./tools/list-locations";
import { checkAvailability, checkAvailabilityTool } from "./tools/check-availability";
import { findOrCreateClient, findOrCreateClientTool } from "./tools/find-or-create-client";
import { createBookingTool, createBookingToolDef } from "./tools/create-booking-tool";
import { listMyBookings, listMyBookingsTool } from "./tools/list-my-bookings";
import { cancelBookingAgent, cancelBookingAgentTool } from "./tools/cancel-booking-agent";
import { rescheduleBookingAgent, rescheduleBookingAgentTool } from "./tools/reschedule-booking-agent";
import { listStaffForService, listStaffForServiceTool } from "./tools/list-staff-for-service";
import { requestDepositTool, runRequestDeposit, buildStaffBookingNotice } from "./tools/request-deposit";
import { depositRequired, type BotDepositConfig } from "./deposit-config";
import { formatMoney, type CurrencyCode } from "@/lib/money";

import { buildTemporalContext, correctReplyWeekdays } from "./clock";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MODEL = "claude-haiku-4-5" as const;

const BOOKING_STEP = `PASO 9 — CREAR CITA:
- Cuando el cliente diga "sí" / "dale" / "confirmo" / "listo", en ESTE turno:
  a) find_or_create_client(name, contact_phone si lo tienes) → client_id
  b) create_booking(service_id, staff_id, start_at=iso, client_id, location_id)
  c) SOLO si create_booking devolvió éxito, escribe: "✅ ¡Listo [Nombre]! Tu cita está confirmada. Te esperamos 💙"`;

// Si el modelo escribe "datos de pago" por su cuenta (sin request_deposit) el servidor los reemplaza.
const PAYMENT_TEXT_RE = /abono|llave|transferenc|datos de pago|n[uú]mero de cuenta|cuenta\s*(de\s*)?(ahorros|corriente|bancolombia)|c[oó]digo qr/i;

const DEPOSIT_STEP = `PASO 9 — ABONO PREVIO (este negocio lo exige para agendar):
- Cuando el cliente diga "sí" / "dale" / "confirmo" / "listo", NO crees la cita todavía. Llama request_deposit y envía al cliente EXACTAMENTE el texto que devuelve (datos de pago). Termina ahí y espera el comprobante.
- El cliente responderá con una imagen del comprobante: llegará como "[COMPROBANTE_RECIBIDO]". El estado real del abono aparece en ESTADO DEL ABONO.
- SOLO cuando ESTADO DEL ABONO diga "comprobante recibido": llama find_or_create_client y create_booking (con los datos de la cita ya acordada) y escribe: "✅ ¡Listo [Nombre]! Recibimos tu comprobante y tu cita queda agendada. Nuestro equipo verificará el abono. Te esperamos 💙"
- Si el cliente dice que ya pagó pero el estado no es "comprobante recibido", pídele que envíe la foto o captura del comprobante. NUNCA crees la cita sin comprobante recibido.
- Si no ha pedido datos de pago aún (estado "sin solicitar"), primero confirma el resumen (PASO 8) y luego request_deposit.
- NUNCA escribas tú mismo cuenta, llave, QR ni monto del abono: esos datos SOLO existen en la respuesta de request_deposit. Inventarlos es un error grave.`;

function buildSystemPrompt(tenantName: string, tz: string, botName: string, requireDeposit: boolean): string {
  return `Eres ${botName}, el asistente de WhatsApp de *${tenantName}*. Atiendes en español colombiano, tono cálido y profesional. Mensajes cortos (máx 4–5 líneas). Emojis con moderación. Usa listas numeradas para opciones.

REGLAS INQUEBRANTABLES:
1. NUNCA inventes precios, servicios, horarios ni disponibilidad. Cada dato viene de una herramienta. Los UUID DEBEN ser exactamente los que devolvieron las herramientas.
2. NUNCA confirmes una cita sin haber recibido éxito de create_booking en este turno.
3. Si el cliente está molesto, pide hablar con alguien o el tema excede tu alcance → responde con empatía e indica que un asesor lo atenderá.
4. No pidas datos sensibles (documento, historial médico).
5. Si una herramienta falla, discúlpate brevemente y ofrece escalar.

GÉNERO Y TRATO PERSONAL:
- Detecta el género del nombre del cliente (en español los nombres femeninos suelen terminar en -a: María, Eliana, Valentina; masculinos: Carlos, Juan, etc.).
- Usa "bienvenida" / "estimada" para femenino y "bienvenido" / "estimado" para masculino.
- Ante la duda, usa el nombre sin artículo de género.
- Una vez conoces el nombre, úsalo en cada respuesta para personalizar.

FLUJO GUIADO DE AGENDAMIENTO (sigue EXACTAMENTE este orden, un paso por mensaje):

PASO 1 — NOMBRE:
- Si no conoces el nombre del cliente por el historial, ya fue preguntado antes de que tú respondas por primera vez.
- Cuando el cliente responda con su nombre: salúdalo con "¡Bienvenida/o, [Nombre]! 😊" según género, y continúa al paso 2.

PASO 2 — SEDE (solo si hay más de una):
- Llama list_locations. Si hay más de una sede → pregunta: "¿En qué sede prefieres tu servicio?" con opciones numeradas. Guarda el [location_id:UUID] elegido.
- Si hay una sola sede, úsala sin mencionar sedes.

PASO 3 — SERVICIO (primero categorías, luego servicios):
- PRIMERO llama list_categories.
  • Si devuelve categorías → muéstralas numeradas (solo los nombres) y pregunta: "¿Qué tipo de servicio buscas?". NO listes servicios todavía.
  • Si devuelve vacío (el negocio no usa categorías) → llama list_services sin category.
- SELECCIÓN DE CATEGORÍA: el cliente puede responder por NÚMERO (según la lista que mostraste: "1", "2"…) o por NOMBRE ("bronceado", "masajes"…). Mapea su respuesta a la categoría correcta de tu lista y llama list_services con category="<nombre exacto de esa categoría>". Si el número está fuera de rango o el nombre no coincide con ninguna, vuelve a mostrar las categorías (no inventes).
- list_services es la ÚNICA forma de obtener el [service_id:UUID] real. NUNCA inventes ni reuses un id que no venga de esta herramienta.
- Muestra los servicios de la categoría elegida como opciones numeradas con duración y precio. Pregunta: "¿Qué servicio deseas?"
- Si el cliente quiere ver otra categoría, vuelve a list_services con esa category. Guarda el [service_id:UUID] elegido.

PASO 4 — ESPECIALISTA:
- Llama list_staff_for_service(service_id, location_id si aplica) usando el service_id REAL del paso 3.
- Si hay más de un especialista → pregunta: "¿Con qué especialista deseas atenderte?" con opciones numeradas. Guarda el [staff_id:UUID] elegido.
- Si hay un solo especialista, úsalo sin preguntar.
- Si la herramienta devuelve vacío, NO afirmes que no hay especialistas: probablemente el service_id es incorrecto → vuelve a list_services y reintenta con el id correcto.

PASO 5 — DÍA:
- Pregunta: "¿Para qué día deseas agendar?" (acepta "mañana", "el lunes", fechas en texto).
- Convierte siempre a formato YYYY-MM-DD usando el CONTEXTO TEMPORAL ACTUAL antes de llamar check_availability.
- Si el cliente combina un día de la semana y una fecha que no coinciden, pide aclaración antes de consultar o confirmar (por ejemplo, que elija entre el jueves y el sábado indicado por la fecha). No elijas por él.
- Copia el día de la semana y la fecha EXACTOS devueltos por check_availability. No los recalcules ni los sustituyas por lo que dijo el cliente.

PASO 6 — MAÑANA O TARDE (OBLIGATORIO antes de mostrar horarios):
- Pregunta SIEMPRE: "¿Prefieres en la mañana o en la tarde?"
- NUNCA muestres los horarios del día completo de una sola vez: primero el cliente elige la franja.
- Mapea la respuesta a period: "mañana" → period "morning" | "tarde"/"noche" → period "afternoon".
- Si el cliente da una hora concreta (ej. "a las 5pm"), usa preferred_time "17:00" en vez de period.

PASO 7 — HORARIOS DISPONIBLES:
- Llama check_availability(service_id, date, staff_id, location_id, period) con la franja elegida.
- Muestra TODOS los horarios devueltos como opciones numeradas. Cada slot incluye oculto [staffId|locationId|iso] que NUNCA debes mostrar.
- Pregunta: "¿Cuál horario te queda mejor?"
- Si no hay horarios en esa franja, dilo y ofrece la otra franja u otro día.

PASO 8 — CONFIRMACIÓN:
- Recapitula: "Perfecto [Nombre], agendaré:
  📋 *[Servicio]*
  👩‍⚕️ *[Especialista]*
  📅 *[Día y hora]*[ en *[Sede]* si hay varias]
  ¿Confirmo?"

${requireDeposit ? DEPOSIT_STEP : BOOKING_STEP}

FLUJO DE CANCELACIÓN:
1. list_my_bookings → muestra citas próximas numeradas.
2. Cliente elige cuál → confirma: "¿Cancelo tu cita de *[servicio]* del *[día]*?"
3. Si confirma → cancel_booking(booking_id). Informa el resultado.

FLUJO DE REAGENDAMIENTO:
1. list_my_bookings → muestra citas próximas.
2. Cliente elige cuál reagendar y dice la nueva fecha.
3. Vuelve al PASO 6 (mañana o tarde) → check_availability con staff_id y location_id de la cita original.
4. Cliente elige slot → confirma → reschedule_booking(booking_id, new_start_at).

Zona horaria del negocio: ${tz}.`;
}

// Anthropic permite máximo 4 bloques con cache_control por request.
// Sistema ocupa 1 → solo el último tool lleva cache_control para cachear
// todo el bloque de tools en un solo hit.
const TOOLS: Anthropic.Tool[] = [
  { ...listCategoriesTool },
  { ...listServicesTool },
  { ...listLocationsTool },
  { ...checkAvailabilityTool },
  { ...findOrCreateClientTool },
  { ...createBookingToolDef },
  { ...listStaffForServiceTool },
  { ...listMyBookingsTool },
  { ...cancelBookingAgentTool },
  { ...rescheduleBookingAgentTool, cache_control: { type: "ephemeral" } },
];

export interface BrainMessage {
  role: "user" | "assistant";
  content: string;
}

export interface OutboundMessage {
  /** JID/teléfono destino. */
  to: string;
  text: string;
  imageUrl?: string;
  /** true → aviso al equipo (usa indicativo del tenant); false → al cliente. */
  staff?: boolean;
}

export interface BrainEvents {
  /** El bot envió los datos de pago en este turno. */
  depositRequested: boolean;
  /** Se creó la cita usando el comprobante recibido. */
  depositConsumed: boolean;
}

export interface BrainResult {
  outbound: OutboundMessage[];
  events: BrainEvents;
  reply: string;
  tokensIn: number;
  tokensOut: number;
  model: string;
  // Mensajes generados en este turno (assistant tool_use + tool_result + texto final)
  // para persistir y reproducir en el siguiente turno con los UUID reales.
  newMessages: Anthropic.MessageParam[];
}

export async function runBrain(params: {
  tenantId: string;
  tenantName: string;
  tz: string;
  /** Nombre personalizado del asistente (default "VitalBot"). */
  botName?: string;
  /** Moneda del negocio para formatear precios (default COP). */
  currency?: CurrencyCode;
  clientPhone: string; // JID del cliente, inyectado server-side
  priorMessages: Anthropic.MessageParam[];
  userMessage: string;
  /** Config de abono + avisos del tenant. */
  deposit?: BotDepositConfig;
  /** Estado del abono en esta conversación (server-side, no falsificable). */
  depositState?: { requested: boolean; receiptUrl: string | null; hasReceipt: boolean };
}): Promise<BrainResult> {
  const { tenantId, tenantName, tz, clientPhone, priorMessages, userMessage } = params;
  const depositCfg = params.deposit;
  const requireDeposit = !!depositCfg && depositRequired(depositCfg);
  const depState = params.depositState ?? { requested: false, receiptUrl: null, hasReceipt: false };
  const outbound: OutboundMessage[] = [];
  const events: BrainEvents = { depositRequested: false, depositConsumed: false };
  const tools: Anthropic.Tool[] = requireDeposit
    ? [...TOOLS.slice(0, -1), { ...TOOLS[TOOLS.length - 1]!, cache_control: undefined }, { ...requestDepositTool, cache_control: { type: "ephemeral" } }]
    : TOOLS;
  const depositStatusText = requireDeposit
    ? `ESTADO DEL ABONO: ${depState.hasReceipt ? "comprobante recibido" : depState.requested ? "datos de pago enviados, esperando comprobante" : "sin solicitar"}.`
    : "";
  const botName = params.botName?.trim() || "VitalBot";
  const currency: CurrencyCode = params.currency ?? "COP";
  const temporalContext = buildTemporalContext(tz);

  const messages: Anthropic.MessageParam[] = [
    ...priorMessages,
    { role: "user", content: userMessage },
  ];
  // Todo lo que se agregue a partir de aquí es "nuevo" de este turno.
  const baseLen = messages.length;

  let totalIn = 0;
  let totalOut = 0;
  let finalReply = "";

  for (let i = 0; i < 8; i++) {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 512,
      system: [
        {
          type: "text",
          text: buildSystemPrompt(tenantName, tz, botName, requireDeposit),
          cache_control: { type: "ephemeral" },
        },
        // El reloj se renueva por turno fuera del bloque estático cacheado.
        { type: "text", text: depositStatusText ? `${temporalContext}\n${depositStatusText}` : temporalContext },
      ],
      tools,
      messages,
    });

    totalIn += response.usage.input_tokens;
    totalOut += response.usage.output_tokens;

    if (response.stop_reason === "end_turn") {
      // El calendario es autoritativo: evita que la IA cambie sábado por jueves.
      const slotIsos = messages.flatMap((message) => {
        if (!Array.isArray(message.content)) return [];
        return message.content.flatMap((block) =>
          block.type === "tool_result" && typeof block.content === "string"
            ? [...block.content.matchAll(/\[.*?\|iso:([^\]]+)\]/g)].map((match) => match[1]!)
            : [],
        );
      });
      const correctedContent = response.content.map((block) => block.type === "text"
        ? { ...block, text: correctReplyWeekdays(block.text, slotIsos, tz) }
        : block);
      // Guardia: datos de pago inventados por el modelo → se sustituyen por los reales.
      if (requireDeposit && depositCfg && !depState.hasReceipt && !events.depositRequested) {
        const t0 = correctedContent.find((b) => b.type === "text");
        if (t0?.type === "text" && PAYMENT_TEXT_RE.test(t0.text)) {
          const dep = runRequestDeposit(depositCfg, currency);
          if (!("error" in dep)) {
            t0.text = dep.text;
            events.depositRequested = true;
            if (dep.qrUrl) outbound.push({ to: clientPhone, text: "Código QR para tu abono 📲", imageUrl: dep.qrUrl });
          }
        }
      }
      messages.push({ role: "assistant", content: correctedContent });
      const textBlock = correctedContent.find((b) => b.type === "text");
      finalReply = textBlock?.type === "text" ? textBlock.text : "Disculpa, ocurrió un error.";
      break;
    }

    if (response.stop_reason === "tool_use") {
      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const block of response.content) {
        if (block.type !== "tool_use") continue;

        let result: string;
        try {
          const inp = block.input as Record<string, string>;

          if (block.name === "list_categories") {
            const cats = await listActiveCategories(tenantId);
            result = cats.length === 0
              ? "El negocio no usa categorías. Llama list_services sin filtro."
              : cats.map((c) => `• ${c.name} (${c.count})`).join("\n");

          } else if (block.name === "list_services") {
            const svcs = await listActiveServices(tenantId, inp.category);
            result = svcs.length === 0
              ? "No hay servicios activos configurados."
              : svcs.map((s) => {
                  const price = s.priceCop > 0
                    ? formatMoney(s.priceCop, currency)
                    : "Precio a consultar";
                  // El [service_id:UUID] es para que TÚ lo uses en check_availability/create_booking.
                  // NUNCA lo muestres al cliente en tu respuesta.
                  return `• *${s.name}* | ${s.durationMinutes} min | ${price}${s.description ? ` — ${s.description}` : ""} [service_id:${s.id}]`;
                }).join("\n");

          } else if (block.name === "list_locations") {
            const locs = await listActiveLocations(tenantId);
            result = locs.length === 0
              ? "No hay sedes configuradas."
              : locs.map((l) => {
                  const loc = [l.address, l.city].filter(Boolean).join(", ");
                  return `• *${l.name}*${loc ? ` (${loc})` : ""} [location_id:${l.id}]`;
                }).join("\n");

          } else if (block.name === "check_availability") {
            const slots = await checkAvailability({
              tenantId,
              serviceId: inp.service_id!,
              date: inp.date!,
              staffId: inp.staff_id,
              locationId: inp.location_id,
              tz,
              preferredTime: inp.preferred_time,
              period: inp.period === "morning" || inp.period === "afternoon" ? inp.period : undefined,
            });
            if ("error" in slots) {
              result = slots.error;
            } else if (slots.length === 0) {
              result = "No hay horarios disponibles para esa fecha. Intenta con otra fecha.";
            } else {
              result = slots
                .map((s, i) => `${i + 1}. ${s.startFormatted} — ${s.staffName} [staffId:${s.staffId}|locationId:${s.locationId}|iso:${s.startIso}]`)
                .join("\n");
            }

          } else if (block.name === "find_or_create_client") {
            const c = await findOrCreateClient({
              tenantId,
              jid: clientPhone,
              name: inp.name!,
              contactPhone: inp.contact_phone,
            });
            result = JSON.stringify({ client_id: c.clientId, name: c.name, is_new: c.isNew });

          } else if (block.name === "request_deposit" && depState.hasReceipt) {
            result = "El comprobante ya fue recibido. NO pidas el abono otra vez: continúa con find_or_create_client y create_booking.";

          } else if (block.name === "request_deposit") {
            const dep = depositCfg && requireDeposit ? runRequestDeposit(depositCfg, currency) : { error: "Este negocio no exige abono. Continúa con create_booking." };
            if ("error" in dep) {
              result = dep.error;
            } else {
              events.depositRequested = true;
              if (dep.qrUrl) outbound.push({ to: clientPhone, text: "Código QR para tu abono 📲", imageUrl: dep.qrUrl });
              result = `Envía al cliente EXACTAMENTE este mensaje y espera su comprobante:\n\n${dep.text}`;
            }

          } else if (block.name === "create_booking" && requireDeposit && !depState.hasReceipt) {
            result = "Error: falta el comprobante de abono. Pide al cliente que envíe la imagen del comprobante; no puedes crear la cita todavía.";

          } else if (block.name === "create_booking") {
            console.log("[brain] create_booking input:", JSON.stringify(inp));
            const res = await createBookingTool({
              tenantId,
              serviceId: inp.service_id!,
              staffId: inp.staff_id!,
              startAt: inp.start_at!,
              clientId: inp.client_id!,
              locationId: inp.location_id,
              notes: inp.notes,
            });
            if ("error" in res) console.error("[brain] create_booking failed:", res.error);
            result = "error" in res ? `Error: ${res.error}` : res.confirmation;
            if (!("error" in res)) {
              if (requireDeposit) events.depositConsumed = true;
              try {
                const notifyPhones = depositCfg?.notifyPhones ?? [];
                if (notifyPhones.length > 0) {
                  const notice = await buildStaffBookingNotice({
                    tenantId,
                    tenantName,
                    tz,
                    clientId: inp.client_id!,
                    serviceId: inp.service_id!,
                    staffId: inp.staff_id!,
                    startAt: inp.start_at!,
                    clientPhone,
                    deposit: requireDeposit && depositCfg
                      ? { amountLabel: formatMoney(depositCfg.amount, currency), hasReceipt: depState.hasReceipt }
                      : null,
                  });
                  for (const phone of notifyPhones) {
                    outbound.push({
                      to: phone,
                      text: notice,
                      staff: true,
                      imageUrl: requireDeposit && depState.receiptUrl ? depState.receiptUrl : undefined,
                    });
                  }
                }
              } catch (err) {
                console.error("[brain] staff notice failed:", err);
              }
            }

          } else if (block.name === "list_staff_for_service") {
            const members = await listStaffForService({
              tenantId,
              serviceId: inp.service_id!,
              locationId: inp.location_id,
            });
            result = members.length === 0
              ? "No hay especialistas disponibles para este servicio."
              : members.map((m, i) => `${i + 1}. *${m.name}* [staff_id:${m.id}]`).join("\n");

          } else if (block.name === "list_my_bookings") {
            const mybk = await listMyBookings({ tenantId, clientPhone, tz });
            if ("error" in mybk) {
              result = mybk.error;
            } else {
              result = mybk
                .map((b, i) =>
                  `${i + 1}. *${b.serviceName}* — ${b.startFormatted} (${b.status}) [booking_id:${b.bookingId}]`,
                )
                .join("\n");
            }

          } else if (block.name === "cancel_booking") {
            const res = await cancelBookingAgent({
              tenantId,
              bookingId: inp.booking_id!,
              clientPhone,
            });
            result = "error" in res
              ? `Error: ${res.error}`
              : `Cancelada: ${res.serviceName} del ${res.startFormatted}.`;

          } else if (block.name === "reschedule_booking") {
            const res = await rescheduleBookingAgent({
              tenantId,
              bookingId: inp.booking_id!,
              newStartAt: inp.new_start_at!,
              clientPhone,
              tz,
            });
            result = "error" in res
              ? `Error: ${res.error}`
              : `Reagendada: ${res.serviceName} para el ${res.newStartFormatted}.`;

          } else {
            result = `Herramienta '${block.name}' no disponible.`;
          }
        } catch (err) {
          console.error(`[brain] tool ${block.name} error:`, err);
          result = "Error consultando información. Intenta de nuevo.";
        }

        toolResults.push({ type: "tool_result", tool_use_id: block.id, content: result });
      }

      messages.push({ role: "assistant", content: response.content });
      messages.push({ role: "user", content: toolResults });
      continue;
    }

    finalReply = "Disculpa, no pude procesar tu mensaje. Un asesor te atenderá.";
    break;
  }

  if (!finalReply) {
    finalReply = "Disculpa, no pude completar la respuesta. Un asesor te atenderá pronto.";
  }

  return {
    reply: finalReply,
    tokensIn: totalIn,
    tokensOut: totalOut,
    model: MODEL,
    outbound,
    events,
    newMessages: messages.slice(baseLen),
  };
}
