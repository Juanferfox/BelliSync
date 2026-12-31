import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { z } from "zod";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { eq } from "drizzle-orm";
import { db, memberships, tenants } from "@vitalsync/db";
import { verifyMcpToken } from "@/lib/mcp/auth";
import {
  resolveMcpContext,
  McpContextError,
  type McpContext,
} from "@/lib/mcp/context";
import { canAccessTool, type McpToolName } from "@/lib/mcp/policy";
import { logMcpAction } from "@/lib/mcp/audit";
import { logMcpCall } from "@/lib/mcp/logger";
import { assertMcpPlan } from "@/lib/mcp/plan";
import { enforceRateLimit, type ToolKind } from "@/lib/mcp/rate-limit";
import { formatMcpError, mcpErrorCode, assertScopeFor } from "@/lib/mcp/errors";
import {
  listServicesMcp,
  listStaffMcp,
  ListStaffInputSchema,
  checkAvailabilityMcp,
  CheckAvailabilityInputSchema,
  searchClientsMcp,
  SearchClientsInputSchema,
  getTodaySummaryMcp,
  listAppointmentsMcp,
  ListAppointmentsInputSchema,
  getClientMcp,
  GetClientInputSchema,
  getSalesReportMcp,
  GetSalesReportInputSchema,
  getLowStockMcp,
  GetLowStockInputSchema,
} from "@/lib/mcp/tools";
import {
  createBookingMcp,
  CreateBookingMcpInput,
  cancelBookingMcp,
  CancelBookingMcpInput,
  rescheduleBookingMcp,
  RescheduleBookingMcpInput,
  createClientMcp,
  CreateClientMcpInput,
} from "@/lib/mcp/write-tools";

// ── Helpers ──────────────────────────────────────────────────────────────────
type ToolExtra = { authInfo?: AuthInfo };

function userIdFrom(extra: ToolExtra): string {
  const uid = extra.authInfo?.extra?.userId;
  if (typeof uid !== "string") throw new McpContextError("INVALID_TOKEN", "Token inválido.");
  return uid;
}

function ok(data: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function fail(err: unknown) {
  // Mensaje accionable y consistente: `[CODE] mensaje` (ver lib/mcp/errors.ts).
  return { content: [{ type: "text" as const, text: formatMcpError(err) }], isError: true };
}

// Resuelve tenant + valida rol para una tool concreta.
async function ctxFor(
  extra: ToolExtra,
  toolName: string,
  business?: string,
): Promise<McpContext> {
  const userId = userIdFrom(extra);
  const context = await resolveMcpContext(userId, business);
  if (!canAccessTool(context.role, toolName)) {
    throw new McpContextError(
      "INVALID_TOKEN",
      `Tu rol (${context.role}) no tiene acceso a la herramienta ${toolName}.`,
    );
  }
  return context;
}

/**
 * Envoltorio común de toda tool con tenant: resuelve contexto + rol, aplica el
 * gating por plan, el rate-limit (read/write) y deja un log estructurado con
 * latencia y resultado. Centraliza el manejo de errores accionables.
 *
 * Orden deliberado: plan ANTES de rate-limit para que una llamada bloqueada por
 * plan no consuma el cupo (ni el tope diario de writes).
 */
async function handle(
  toolName: McpToolName,
  kind: ToolKind,
  extra: ToolExtra,
  business: string | undefined,
  fn: (ctx: McpContext) => Promise<Record<string, unknown>>,
) {
  const start = Date.now();
  let userId = "unknown";
  let tenantId = "unknown";
  try {
    assertScopeFor(kind, extra.authInfo?.scopes);
    const ctx = await ctxFor(extra, toolName, business);
    userId = ctx.userId;
    tenantId = ctx.tenantId;
    await assertMcpPlan(ctx.tenantId);
    await enforceRateLimit(ctx.userId, kind);
    const data = await fn(ctx);
    logMcpCall({ userId, tenantId, tool: toolName, kind, ms: Date.now() - start, result: "ok" });
    return ok(data);
  } catch (e) {
    logMcpCall({
      userId,
      tenantId,
      tool: toolName,
      kind,
      ms: Date.now() - start,
      result: "error",
      code: mcpErrorCode(e),
    });
    return fail(e);
  }
}

const businessArg = {
  business: z
    .string()
    .optional()
    .describe("Slug del negocio. Requerido solo si perteneces a más de uno (usa list_businesses)."),
};

// ── Handler MCP ────────────────────────────────────────────────────────────────
const handler = createMcpHandler(
  (server) => {
    // list_businesses — no requiere tenant resuelto (es el que desambigua)
    server.registerTool(
      "list_businesses",
      {
        description:
          "Lista los negocios (tenants) a los que el usuario tiene acceso, con su rol en cada uno.",
        inputSchema: {},
        annotations: { readOnlyHint: true },
      },
      async (_args, extra) => {
        // Caso especial: es el desambiguador, no resuelve un tenant ni se gatea
        // por plan (el usuario aún no eligió negocio). Solo rate-limit + log.
        const start = Date.now();
        let userId = "unknown";
        try {
          userId = userIdFrom(extra as ToolExtra);
          await enforceRateLimit(userId, "read");
          const rows = await db
            .select({
              id: memberships.tenantId,
              slug: tenants.slug,
              name: tenants.name,
              role: memberships.role,
            })
            .from(memberships)
            .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
            .where(eq(memberships.userId, userId));
          logMcpCall({ userId, tenantId: "-", tool: "list_businesses", kind: "read", ms: Date.now() - start, result: "ok" });
          return ok({ businesses: rows });
        } catch (e) {
          logMcpCall({ userId, tenantId: "-", tool: "list_businesses", kind: "read", ms: Date.now() - start, result: "error", code: mcpErrorCode(e) });
          return fail(e);
        }
      },
    );

    server.registerTool(
      "list_services",
      {
        description:
          "Catálogo de servicios activos del negocio: nombre, descripción, duración y precio en COP.",
        inputSchema: businessArg,
        annotations: { readOnlyHint: true },
      },
      (args, extra) =>
        handle("list_services", "read", extra as ToolExtra, args.business, async (ctx) => {
          const res = await listServicesMcp(ctx.tenantId);
          await logMcpAction({ tenantId: ctx.tenantId, userId: ctx.userId, tool: "list_services" });
          return res;
        }),
    );

    server.registerTool(
      "list_staff",
      {
        description: "Lista los especialistas activos. Opcionalmente filtra por servicio.",
        inputSchema: { ...businessArg, ...ListStaffInputSchema.shape },
        annotations: { readOnlyHint: true },
      },
      (args, extra) =>
        handle("list_staff", "read", extra as ToolExtra, args.business, async (ctx) => {
          const res = await listStaffMcp(ctx.tenantId, args);
          await logMcpAction({ tenantId: ctx.tenantId, userId: ctx.userId, tool: "list_staff" });
          return res;
        }),
    );

    server.registerTool(
      "check_availability",
      {
        description:
          "Horarios disponibles para un servicio en una fecha (YYYY-MM-DD). Opcional: especialista y sede.",
        inputSchema: { ...businessArg, ...CheckAvailabilityInputSchema.shape },
        annotations: { readOnlyHint: true },
      },
      (args, extra) =>
        handle("check_availability", "read", extra as ToolExtra, args.business, async (ctx) => {
          const res = await checkAvailabilityMcp(ctx.tenantId, args);
          await logMcpAction({ tenantId: ctx.tenantId, userId: ctx.userId, tool: "check_availability" });
          return res;
        }),
    );

    server.registerTool(
      "search_clients",
      {
        description: "Busca clientes por nombre o teléfono (coincidencia parcial).",
        inputSchema: { ...businessArg, ...SearchClientsInputSchema.shape },
        annotations: { readOnlyHint: true },
      },
      (args, extra) =>
        handle("search_clients", "read", extra as ToolExtra, args.business, async (ctx) => {
          const res = await searchClientsMcp(ctx.tenantId, args);
          await logMcpAction({
            tenantId: ctx.tenantId,
            userId: ctx.userId,
            tool: "search_clients",
            metadata: { query: args.query },
          });
          return res;
        }),
    );

    // ── Fase 2: lectura de reportes / agenda / cliente ──────────────────────
    server.registerTool(
      "get_today_summary",
      {
        description:
          "Panel del día en una llamada: citas de hoy y próximas, clientes nuevos y ventas del día (ventas solo para owner/admin).",
        inputSchema: businessArg,
        annotations: { readOnlyHint: true },
      },
      (args, extra) =>
        handle("get_today_summary", "read", extra as ToolExtra, args.business, async (ctx) => {
          const res = await getTodaySummaryMcp(ctx.tenantId, ctx.role);
          await logMcpAction({ tenantId: ctx.tenantId, userId: ctx.userId, tool: "get_today_summary" });
          return res;
        }),
    );

    server.registerTool(
      "list_appointments",
      {
        description:
          "Citas en un rango de fechas (YYYY-MM-DD), con filtros opcionales de estado y especialista. Paginado (máx 50).",
        inputSchema: { ...businessArg, ...ListAppointmentsInputSchema.shape },
        annotations: { readOnlyHint: true },
      },
      (args, extra) =>
        handle("list_appointments", "read", extra as ToolExtra, args.business, async (ctx) => {
          const res = await listAppointmentsMcp(ctx.tenantId, args);
          await logMcpAction({ tenantId: ctx.tenantId, userId: ctx.userId, tool: "list_appointments" });
          return res;
        }),
    );

    server.registerTool(
      "get_client",
      {
        description: "Perfil de un cliente con su historial de citas reciente y paquetes activos.",
        inputSchema: { ...businessArg, ...GetClientInputSchema.shape },
        annotations: { readOnlyHint: true },
      },
      (args, extra) =>
        handle("get_client", "read", extra as ToolExtra, args.business, async (ctx) => {
          const res = await getClientMcp(ctx.tenantId, args);
          await logMcpAction({
            tenantId: ctx.tenantId,
            userId: ctx.userId,
            tool: "get_client",
            entityType: "client",
            entityId: args.client_id,
          });
          return res;
        }),
    );

    server.registerTool(
      "get_sales_report",
      {
        description:
          "Totales de ventas por método de pago (efectivo/transferencia/tarjeta) en un rango de fechas. Solo owner/admin.",
        inputSchema: { ...businessArg, ...GetSalesReportInputSchema.shape },
        annotations: { readOnlyHint: true },
      },
      (args, extra) =>
        handle("get_sales_report", "read", extra as ToolExtra, args.business, async (ctx) => {
          // Re-validación dentro del handler (defensa en profundidad).
          if (ctx.role !== "owner" && ctx.role !== "admin") {
            throw new McpContextError("INVALID_TOKEN", "Solo owner/admin pueden ver reportes financieros.");
          }
          const res = await getSalesReportMcp(ctx.tenantId, args);
          await logMcpAction({ tenantId: ctx.tenantId, userId: ctx.userId, tool: "get_sales_report" });
          return res;
        }),
    );

    server.registerTool(
      "get_low_stock",
      {
        description: "Productos con stock por debajo del umbral. Solo owner/admin.",
        inputSchema: { ...businessArg, ...GetLowStockInputSchema.shape },
        annotations: { readOnlyHint: true },
      },
      (args, extra) =>
        handle("get_low_stock", "read", extra as ToolExtra, args.business, async (ctx) => {
          if (ctx.role !== "owner" && ctx.role !== "admin") {
            throw new McpContextError("INVALID_TOKEN", "Solo owner/admin pueden ver inventario.");
          }
          const res = await getLowStockMcp(ctx.tenantId, args);
          await logMcpAction({ tenantId: ctx.tenantId, userId: ctx.userId, tool: "get_low_stock" });
          return res;
        }),
    );

    // ── Fase 3: escritura acotada y reversible ──────────────────────────────
    server.registerTool(
      "create_booking",
      {
        description:
          "Agenda una cita. Úsalo SOLO tras confirmar con el usuario. Requiere service_id, staff_id, start_at (ISO del slot de check_availability) y client_id. Idempotente: no duplica una cita idéntica.",
        inputSchema: { ...businessArg, ...CreateBookingMcpInput.shape },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      },
      (args, extra) =>
        handle("create_booking", "write", extra as ToolExtra, args.business, async (ctx) => {
          const res = await createBookingMcp(ctx.tenantId, args);
          if ("error" in res) throw new Error(res.error);
          await logMcpAction({
            tenantId: ctx.tenantId, userId: ctx.userId, tool: "create_booking",
            entityType: "booking", entityId: res.bookingId,
            metadata: { service_id: args.service_id, staff_id: args.staff_id, start_at: args.start_at, idempotent: res.idempotent },
          });
          return res;
        }),
    );

    server.registerTool(
      "cancel_booking",
      {
        description:
          "Cancela una cita del negocio (reversible: queda en estado cancelada). Requiere booking_id. Cancela los recordatorios programados.",
        inputSchema: { ...businessArg, ...CancelBookingMcpInput.shape },
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      (args, extra) =>
        handle("cancel_booking", "write", extra as ToolExtra, args.business, async (ctx) => {
          const res = await cancelBookingMcp(ctx.tenantId, ctx.userId, args);
          if ("error" in res) throw new Error(res.error);
          await logMcpAction({
            tenantId: ctx.tenantId, userId: ctx.userId, tool: "cancel_booking",
            entityType: "booking", entityId: args.booking_id, metadata: { reason: args.reason ?? null },
          });
          return res;
        }),
    );

    server.registerTool(
      "reschedule_booking",
      {
        description:
          "Reagenda una cita a un nuevo horario (slot de check_availability). Requiere booking_id y new_start_at (ISO). Reprograma los recordatorios.",
        inputSchema: { ...businessArg, ...RescheduleBookingMcpInput.shape },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      (args, extra) =>
        handle("reschedule_booking", "write", extra as ToolExtra, args.business, async (ctx) => {
          const res = await rescheduleBookingMcp(ctx.tenantId, args);
          if ("error" in res) throw new Error(res.error);
          await logMcpAction({
            tenantId: ctx.tenantId, userId: ctx.userId, tool: "reschedule_booking",
            entityType: "booking", entityId: args.booking_id, metadata: { new_start_at: args.new_start_at },
          });
          return res;
        }),
    );

    server.registerTool(
      "create_client",
      {
        description:
          "Registra un cliente nuevo (name + phone, email opcional). Deduplicación por teléfono dentro del negocio: si ya existe, devuelve el existente.",
        inputSchema: { ...businessArg, ...CreateClientMcpInput.shape },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      },
      (args, extra) =>
        handle("create_client", "write", extra as ToolExtra, args.business, async (ctx) => {
          const res = await createClientMcp(ctx.tenantId, args);
          if ("error" in res) throw new Error(res.error);
          await logMcpAction({
            tenantId: ctx.tenantId, userId: ctx.userId, tool: "create_client",
            entityType: "client", entityId: res.clientId, metadata: { created: res.created },
          });
          return res;
        }),
    );
  },
  { serverInfo: { name: "vitalsync", version: "0.1.0" } },
  { basePath: "/api/mcp", disableSse: true },
);

// Envuelve con autenticación OAuth 2.1. mcp-handler responde 401 +
// WWW-Authenticate apuntando al metadata si el token falta o es inválido.
const authHandler = withMcpAuth(handler, verifyMcpToken, {
  required: true,
  resourceMetadataPath: "/.well-known/oauth-protected-resource",
});

export { authHandler as GET, authHandler as POST, authHandler as DELETE };
