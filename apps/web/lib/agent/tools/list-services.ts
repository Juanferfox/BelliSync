import "server-only";
import { db, services, serviceCategories } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";

export interface ServiceInfo {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  priceCop: number;
  category: string | null;
}

/**
 * Servicios activos del tenant. Si se pasa `categoryFilter`, solo devuelve los
 * de esa categoría (match por nombre, sin distinguir mayúsculas/tildes). El
 * valor especial "otros"/"sin categoría" devuelve los servicios sin categoría.
 */
export async function listActiveServices(
  tenantId: string,
  categoryFilter?: string,
): Promise<ServiceInfo[]> {
  const rows = await db
    .select({
      id: services.id,
      name: services.name,
      description: services.description,
      durationMinutes: services.durationMinutes,
      priceCents: services.priceCents,
      categoryName: serviceCategories.name,
    })
    .from(services)
    .leftJoin(serviceCategories, eq(services.categoryId, serviceCategories.id))
    .where(
      and(
        eq(services.tenantId, tenantId),
        eq(services.isActive, true),
        isNull(services.deletedAt),
      ),
    );

  const mapped = rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    durationMinutes: r.durationMinutes,
    // priceCents ya está en pesos (no centavos reales en CO)
    priceCop: r.priceCents,
    category: r.categoryName ?? null,
  }));

  if (!categoryFilter) return mapped;

  const norm = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  const wanted = norm(categoryFilter);
  const isOtros = wanted === "otros" || wanted === "sin categoria" || wanted === "otro";

  return mapped.filter((s) =>
    isOtros ? s.category == null : s.category != null && norm(s.category) === wanted,
  );
}

export interface CategoryInfo {
  name: string;
  count: number;
}

/**
 * Categorías de servicios del tenant que tienen al menos un servicio activo,
 * ordenadas por sortOrder. Añade "Otros" al final si hay servicios activos sin
 * categoría. Devuelve [] si el tenant no usa categorías.
 */
export async function listActiveCategories(tenantId: string): Promise<CategoryInfo[]> {
  const svcs = await listActiveServices(tenantId);

  const cats = await db
    .select({ name: serviceCategories.name, sortOrder: serviceCategories.sortOrder })
    .from(serviceCategories)
    .where(eq(serviceCategories.tenantId, tenantId))
    .orderBy(serviceCategories.sortOrder, serviceCategories.name);

  const out: CategoryInfo[] = [];
  for (const c of cats) {
    const count = svcs.filter((s) => s.category === c.name).length;
    if (count > 0) out.push({ name: c.name, count });
  }
  const uncategorized = svcs.filter((s) => s.category == null).length;
  if (out.length > 0 && uncategorized > 0) {
    out.push({ name: "Otros", count: uncategorized });
  }
  return out;
}

// Tool definitions for Claude
export const listCategoriesTool = {
  name: "list_categories" as const,
  description:
    "Devuelve las categorías de servicios del negocio (con cuántos servicios tiene cada una). Úsalo ANTES de list_services cuando el cliente pregunte qué servicios ofrecen, para presentar primero las categorías y no abrumar con toda la lista. Si devuelve vacío, el negocio no usa categorías: pasa directo a list_services.",
  input_schema: {
    type: "object" as const,
    properties: {},
    required: [],
  },
};

export const listServicesTool = {
  name: "list_services" as const,
  description:
    "Obtiene los servicios activos del negocio con nombre, descripción, duración y precio. Si pasas `category`, solo devuelve los de esa categoría (úsalo después de que el cliente elija una categoría de list_categories). Sin `category` devuelve todos.",
  input_schema: {
    type: "object" as const,
    properties: {
      category: {
        type: "string" as const,
        description:
          "Nombre exacto de la categoría elegida por el cliente (tal cual la devolvió list_categories). Opcional.",
      },
    },
    required: [],
  },
};
