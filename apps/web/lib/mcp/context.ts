import { db, memberships, tenants } from "@vitalsync/db";
import { eq, and } from "drizzle-orm";

export type MembershipRole = "owner" | "admin" | "staff" | "reception";

export interface McpContext {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  userId: string;
  role: MembershipRole;
}

export class McpContextError extends Error {
  constructor(
    public code:
      | "NO_BUSINESS"
      | "AMBIGUOUS_BUSINESS"
      | "INVALID_BUSINESS"
      | "INVALID_TOKEN",
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "McpContextError";
  }
}

export async function resolveMcpContext(
  userId: string,
  businessSlug?: string,
): Promise<McpContext> {
  if (!userId) {
    throw new McpContextError("INVALID_TOKEN", "User ID is required");
  }

  // Query all memberships for this user with tenant info
  const userMemberships = await db
    .select({
      tenantId: memberships.tenantId,
      tenantSlug: tenants.slug,
      tenantName: tenants.name,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
    .where(eq(memberships.userId, userId));

  // Case 1: No memberships
  if (userMemberships.length === 0) {
    throw new McpContextError(
      "NO_BUSINESS",
      "User has no associated businesses. Please create or join a business first.",
    );
  }

  // Si se pide un negocio explícito, SIEMPRE validarlo contra las membresías
  // (incluso con una sola). Evita devolver datos de otro tenant con etiqueta
  // equivocada cuando el usuario pide un negocio del que no es miembro.
  if (businessSlug) {
    const matching = userMemberships.find((m) => m.tenantSlug === businessSlug);
    if (!matching) {
      const available = userMemberships.map((m) => m.tenantSlug).join(", ");
      throw new McpContextError(
        "INVALID_BUSINESS",
        `No tienes acceso al negocio "${businessSlug}". Negocios disponibles: ${available || "ninguno"}.`,
        { requestedSlug: businessSlug, availableSlugs: userMemberships.map((m) => m.tenantSlug) },
      );
    }
    return {
      tenantId: matching.tenantId,
      tenantSlug: matching.tenantSlug,
      tenantName: matching.tenantName,
      userId,
      role: matching.role as MembershipRole,
    };
  }

  // Sin negocio explícito: si hay exactamente uno, usarlo.
  if (userMemberships.length === 1) {
    const [membership] = userMemberships;
    if (!membership) {
      throw new McpContextError("NO_BUSINESS", "User has no associated businesses.");
    }
    return {
      tenantId: membership.tenantId,
      tenantSlug: membership.tenantSlug,
      tenantName: membership.tenantName,
      userId,
      role: membership.role as MembershipRole,
    };
  }

  // Varios negocios y ninguno especificado → ambiguo.
  {
    const businesses = userMemberships.map((m) => ({
      slug: m.tenantSlug,
      name: m.tenantName,
      role: m.role,
    }));
    throw new McpContextError(
      "AMBIGUOUS_BUSINESS",
      `Tienes acceso a varios negocios. Especifica cuál con el parámetro 'business'. Disponibles: ${businesses.map((b) => b.slug).join(", ")}`,
      { businesses },
    );
  }
}
