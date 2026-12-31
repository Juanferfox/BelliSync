"use server";

import { revalidatePath } from "next/cache";
import { db, bookings, servicePackages, packageItems, clientPackages, clientPackageSessions, clientPackageProducts, services, products, packagePayments, stockMovements, clients, tenants } from "@vitalsync/db";
import { eq, and, sql, inArray } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";
import { sendReceiptEmail } from "@vitalsync/notifications";
import { consumeSuppliesForPackageSession } from "@/lib/supplies-consumption";
import { servicePackageSchema, assignPackageSchema, updateClientPackageSchema } from "@/lib/schemas/package";

const ABONO_METHODS = ["cash", "transfer", "card"] as const;
type AbonoMethod = (typeof ABONO_METHODS)[number];

/**
 * "YYYY-MM-DD" → instante a mediodía UTC. Guardar a medianoche UTC hace que en
 * Colombia (UTC-5) la fecha se muestre un día antes; el mediodía evita ese corrimiento.
 */
function ymdToNoonUtc(ymd?: string | null): Date | null {
  if (!ymd) return null;
  const d = new Date(`${ymd.slice(0, 10)}T12:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Registra un abono (pago parcial) contra un paquete de cliente. Cualquier
 * miembro puede hacerlo (trabajo de recepción/caja). Valida pertenencia al
 * tenant. El monto debe ser positivo; no se permite abonar más que el saldo.
 */
export async function recordPackagePayment(input: {
  clientPackageId: string;
  amountCents: number;
  method: AbonoMethod;
  paidAt?: string; // YYYY-MM-DD opcional (default ahora)
  notes?: string | null;
}): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  if (!ABONO_METHODS.includes(input.method)) return { error: "Método de pago inválido" };
  const amount = Math.trunc(Number(input.amountCents) || 0);
  if (amount <= 0) return { error: "El monto del abono debe ser mayor a 0." };

  // El paquete debe pertenecer al tenant (con client + package para email).
  const cp = await db.query.clientPackages.findFirst({
    where: and(eq(clientPackages.id, input.clientPackageId), eq(clientPackages.tenantId, member.tenantId)),
    with: {
      client: { columns: { name: true, email: true } },
      package: { columns: { name: true } },
      products: { columns: { qty: true, unitPriceCents: true, paidAt: true } },
    },
  });
  if (!cp) return { error: "Paquete no encontrado" };

  // Saldo total = tratamiento + productos ad-hoc sin pagar − abonado previo.
  // Los productos ya marcados como "pagado" no cuentan en el saldo pendiente.
  const unpaidProductsTotalCents = (cp.products ?? [])
    .filter((p) => !p.paidAt)
    .reduce((s, p) => s + p.qty * p.unitPriceCents, 0);
  const fullTotal = cp.paidCents + unpaidProductsTotalCents;

  const [agg] = await db
    .select({ abonado: sql<number>`coalesce(sum(${packagePayments.amountCents}), 0)` })
    .from(packagePayments)
    .where(eq(packagePayments.clientPackageId, cp.id));
  const abonado = Number(agg?.abonado ?? 0);
  const saldo = fullTotal - abonado;
  if (saldo <= 0) return { error: "Este tratamiento ya está pagado por completo." };
  if (amount > saldo) return { error: "El abono supera el saldo pendiente." };

  let paidAt: Date | undefined;
  if (input.paidAt) {
    const d = new Date(`${input.paidAt}T12:00:00.000Z`);
    if (Number.isNaN(d.getTime())) return { error: "Fecha inválida" };
    paidAt = d;
  }

  const notes = (input.notes ?? "").trim().slice(0, 500) || null;
  const effectivePaidAt = paidAt ?? new Date();

  await db.insert(packagePayments).values({
    tenantId: member.tenantId,
    clientPackageId: cp.id,
    amountCents: amount,
    method: input.method,
    paidAt: effectivePaidAt,
    notes,
    createdBy: member.userId,
  });

  revalidatePath("/clients");
  revalidatePath("/reports/cash");

  // Soporte por email — best effort, no bloquea si falla.
  if (cp.client?.email) {
    try {
      const tenant = await db.query.tenants.findFirst({
        where: eq(tenants.id, member.tenantId),
        columns: { name: true },
      });
      const METHOD_LABEL: Record<string, string> = { cash: "Efectivo", transfer: "Transferencia", card: "Tarjeta" };
      const date = effectivePaidAt.toLocaleDateString("es-CO", {
        timeZone: "America/Bogota", year: "numeric", month: "long", day: "numeric",
      });
      await sendReceiptEmail(member.tenantId, cp.client.email, {
        businessName: tenant?.name ?? "BelliSync",
        clientName: cp.client.name,
        folio: `ABONO-${cp.id.slice(0, 6).toUpperCase()}`,
        date,
        items: [{ name: `Abono — ${cp.package?.name ?? "Paquete"}`, qty: 1, totalCents: amount }],
        totalCents: amount,
        method: METHOD_LABEL[input.method] ?? input.method,
      });
    } catch {
      // no bloquear el flujo si el email falla
    }
  }

  return { success: true };
}

/**
 * Edita un abono ya registrado (monto, método, fecha o nota). Valida que el
 * nuevo monto no haga que lo abonado supere el total del tratamiento.
 */
export async function updatePackagePayment(input: {
  id: string;
  amountCents: number;
  method: AbonoMethod;
  paidAt: string; // YYYY-MM-DD
  notes?: string | null;
}): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  if (!ABONO_METHODS.includes(input.method)) return { error: "Método de pago inválido" };
  const amount = Math.trunc(Number(input.amountCents) || 0);
  if (amount <= 0) return { error: "El monto del abono debe ser mayor a 0." };

  const paidAt = ymdToNoonUtc(input.paidAt);
  if (!paidAt) return { error: "Fecha inválida" };

  const payment = await db.query.packagePayments.findFirst({
    where: and(eq(packagePayments.id, input.id), eq(packagePayments.tenantId, member.tenantId)),
    columns: { id: true, clientPackageId: true },
  });
  if (!payment) return { error: "Abono no encontrado" };

  const cp = await db.query.clientPackages.findFirst({
    where: eq(clientPackages.id, payment.clientPackageId),
    columns: { paidCents: true },
    with: { products: { columns: { qty: true, unitPriceCents: true, paidAt: true } } },
  });
  if (!cp) return { error: "Paquete no encontrado" };

  const [agg] = await db
    .select({ abonado: sql<number>`coalesce(sum(${packagePayments.amountCents}), 0)` })
    .from(packagePayments)
    .where(
      and(
        eq(packagePayments.clientPackageId, payment.clientPackageId),
        sql`${packagePayments.id} <> ${payment.id}`,
      ),
    );
  const otros = Number(agg?.abonado ?? 0);
  const unpaidProductsTotal = (cp.products ?? [])
    .filter((p) => !p.paidAt)
    .reduce((s, p) => s + p.qty * p.unitPriceCents, 0);
  if (otros + amount > cp.paidCents + unpaidProductsTotal) {
    return { error: "El abono supera el saldo pendiente." };
  }

  await db
    .update(packagePayments)
    .set({
      amountCents: amount,
      method: input.method,
      paidAt,
      notes: (input.notes ?? "").trim().slice(0, 500) || null,
    })
    .where(and(eq(packagePayments.id, input.id), eq(packagePayments.tenantId, member.tenantId)));

  revalidatePath("/clients");
  revalidatePath("/reports/cash");
  return { success: true };
}

/** Elimina un abono (corrección). Solo owner/admin. Tenant-scoped. */
export async function deletePackagePayment(
  id: string,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  await db
    .delete(packagePayments)
    .where(and(eq(packagePayments.id, id), eq(packagePayments.tenantId, member.tenantId)));

  revalidatePath("/clients");
  revalidatePath("/reports/cash");
  return { success: true };
}

// ── Create package ─────────────────────────────────────────────────────────

export async function createPackage(formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Solo el dueño o un admin puede hacer esto." };

  // Parse items JSON from hidden field
  let itemsRaw: unknown;
  try {
    itemsRaw = JSON.parse(formData.get("items") as string);
  } catch {
    return { error: "Ítems inválidos" };
  }

  const parsed = servicePackageSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") || null,
    priceCents: formData.get("priceCents"),
    originalPriceCents: formData.get("originalPriceCents") || null,
    isPromotion: formData.get("isPromotion") === "true",
    promoLabel: formData.get("promoLabel") || null,
    promoStart: formData.get("promoStart") || null,
    promoEnd: formData.get("promoEnd") || null,
    isActive: formData.get("isActive") !== "false",
    items: itemsRaw,
  });

  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  const { items, ...pkg } = parsed.data;

  const rows = await db
    .insert(servicePackages)
    .values({ ...pkg, tenantId: member.tenantId })
    .returning({ id: servicePackages.id });

  const newPkg = rows[0];
  if (!newPkg) return { error: "Error al crear el paquete" };

  // Insert items
  if (items.length > 0) {
    await db.insert(packageItems).values(
      items.map((it) => ({
        packageId: newPkg.id,
        serviceId: it.serviceId ?? null,
        productId: it.productId ?? null,
        sessions: it.sessions,
      }))
    );
  }

  revalidatePath("/packages");
  return { id: newPkg.id };
}

// ── Update package ─────────────────────────────────────────────────────────

export async function updatePackage(packageId: string, formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Solo el dueño o un admin puede hacer esto." };

  let itemsRaw: unknown;
  try {
    itemsRaw = JSON.parse(formData.get("items") as string);
  } catch {
    return { error: "Ítems inválidos" };
  }

  const parsed = servicePackageSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") || null,
    priceCents: formData.get("priceCents"),
    originalPriceCents: formData.get("originalPriceCents") || null,
    isPromotion: formData.get("isPromotion") === "true",
    promoLabel: formData.get("promoLabel") || null,
    promoStart: formData.get("promoStart") || null,
    promoEnd: formData.get("promoEnd") || null,
    isActive: formData.get("isActive") !== "false",
    items: itemsRaw,
  });

  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  const { items, ...pkg } = parsed.data;

  await db
    .update(servicePackages)
    .set({ ...pkg, updatedAt: new Date() })
    .where(and(eq(servicePackages.id, packageId), eq(servicePackages.tenantId, member.tenantId)));

  // Replace all items
  await db.delete(packageItems).where(eq(packageItems.packageId, packageId));
  if (items.length > 0) {
    await db.insert(packageItems).values(
      items.map((it) => ({
        packageId,
        serviceId: it.serviceId ?? null,
        productId: it.productId ?? null,
        sessions: it.sessions,
      }))
    );
  }

  revalidatePath("/packages");
  revalidatePath(`/packages/${packageId}/edit`);
  return { success: true };
}

// ── Toggle active ──────────────────────────────────────────────────────────

export async function togglePackageActive(packageId: string, isActive: boolean) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Solo el dueño o un admin puede hacer esto." };

  await db
    .update(servicePackages)
    .set({ isActive, updatedAt: new Date() })
    .where(and(eq(servicePackages.id, packageId), eq(servicePackages.tenantId, member.tenantId)));

  revalidatePath("/packages");
  return { success: true };
}

// ── Delete package ─────────────────────────────────────────────────────────

export async function deletePackage(packageId: string) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Solo el dueño o un admin puede hacer esto." };

  await db
    .update(servicePackages)
    .set({ deletedAt: new Date() })
    .where(and(eq(servicePackages.id, packageId), eq(servicePackages.tenantId, member.tenantId)));

  revalidatePath("/packages");
  return { success: true };
}

// ── Assign package to client ───────────────────────────────────────────────

export async function assignPackageToClient(formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  const parsed = assignPackageSchema.safeParse({
    clientId: formData.get("clientId"),
    packageId: formData.get("packageId"),
    paidCents: formData.get("paidCents"),
    purchasedAt: formData.get("purchasedAt") || null,
    expiresAt: formData.get("expiresAt") || null,
  });

  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };
  const { clientId, packageId, paidCents, purchasedAt, expiresAt } = parsed.data;

  // El cliente y el paquete deben pertenecer al tenant del usuario.
  const [ownClient, ownPackage] = await Promise.all([
    db.query.clients.findFirst({
      where: and(eq(clients.id, clientId), eq(clients.tenantId, member.tenantId)),
      columns: { id: true },
    }),
    db.query.servicePackages.findFirst({
      where: and(eq(servicePackages.id, packageId), eq(servicePackages.tenantId, member.tenantId)),
      columns: { id: true },
    }),
  ]);
  if (!ownClient || !ownPackage) return { error: "Cliente o paquete no encontrado" };

  // Fetch package items to generate session rows
  const items = await db.query.packageItems.findMany({
    where: eq(packageItems.packageId, packageId),
  });

  if (items.length === 0) return { error: "El paquete no tiene ítems" };

  const cpRows = await db
    .insert(clientPackages)
    .values({
      tenantId: member.tenantId,
      clientId,
      packageId,
      paidCents,
      ...(ymdToNoonUtc(purchasedAt) ? { purchasedAt: ymdToNoonUtc(purchasedAt)! } : {}),
      expiresAt: ymdToNoonUtc(expiresAt),
      status: "active",
    })
    .returning({ id: clientPackages.id });

  const cp = cpRows[0];
  if (!cp) return { error: "Error al asignar el paquete" };

  // Auto-generate session rows: one per session per item
  const sessionRows = items.flatMap((item) =>
    Array.from({ length: item.sessions }, (_, i) => ({
      clientPackageId: cp.id,
      packageItemId: item.id,
      sessionNumber: i + 1,
      status: "pending" as const,
    }))
  );

  if (sessionRows.length > 0) {
    await db.insert(clientPackageSessions).values(sessionRows);
  }

  revalidatePath(`/clients/${clientId}`);
  return { success: true, clientPackageId: cp.id };
}

// ── Update session status ──────────────────────────────────────────────────

export async function updateSessionStatus(
  sessionId: string,
  status: "pending" | "completed" | "skipped",
  bookingId?: string
) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  // La cita vinculada debe ser del mismo tenant.
  if (bookingId) {
    const own = await db.query.bookings.findFirst({
      where: and(eq(bookings.id, bookingId), eq(bookings.tenantId, member.tenantId)),
      columns: { id: true },
    });
    if (!own) return { error: "Cita no encontrada" };
  }

  // client_package_sessions no tiene tenant_id: se valida vía client_packages.
  await db
    .update(clientPackageSessions)
    .set({
      status,
      bookingId: bookingId ?? null,
      completedAt: status === "completed" ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(clientPackageSessions.id, sessionId),
        inArray(
          clientPackageSessions.clientPackageId,
          db
            .select({ id: clientPackages.id })
            .from(clientPackages)
            .where(eq(clientPackages.tenantId, member.tenantId)),
        ),
      ),
    );

  // Check if all sessions of the client_package are done → auto-complete
  // (fire-and-forget style, no need to block)

  revalidatePath("/clients");
  return { success: true };
}

// ── Update session details (status + notes) ────────────────────────────────

/**
 * Guarda estado y/o nota de una sesión de paquete. La nota sirve para registrar
 * qué se hizo en cada sesión (evita repetir procedimientos).
 * `client_package_sessions` no tiene tenant_id, así que se valida la pertenencia
 * vía subconsulta sobre client_packages del tenant del usuario.
 */
export async function saveSessionDetails(
  sessionId: string,
  input: {
    status?: "pending" | "completed" | "skipped";
    notes?: string | null;
    /** YYYY-MM-DD — fecha en que se realizó (solo aplica si queda "completed"). */
    completedAt?: string | null;
    /** Cantidades reales de insumo usadas en esta sesión. Sin esto se aplica
     *  la receta del servicio, como antes. */
    supplyOverrides?: { supplyId: string; qty: number }[] | null;
  },
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  const set: Record<string, unknown> = { updatedAt: new Date() };
  if (input.status !== undefined) {
    set.status = input.status;
    if (input.status === "completed") {
      // Permite registrar una sesión con fecha retroactiva.
      const chosen = ymdToNoonUtc(input.completedAt);
      if (input.completedAt && !chosen) return { error: "Fecha de sesión inválida" };
      set.completedAt = chosen ?? new Date();
    } else {
      set.completedAt = null;
    }
  }
  if (input.notes !== undefined) {
    set.notes = (input.notes ?? "").trim().slice(0, 2000) || null;
  }

  await db
    .update(clientPackageSessions)
    .set(set)
    .where(
      and(
        eq(clientPackageSessions.id, sessionId),
        inArray(
          clientPackageSessions.clientPackageId,
          db
            .select({ id: clientPackages.id })
            .from(clientPackages)
            .where(eq(clientPackages.tenantId, member.tenantId)),
        ),
      ),
    );

  // Si la sesión pasó a "completada", consume la receta del servicio (idempotente).
  if (input.status === "completed") {
    const sess = await db.query.clientPackageSessions.findFirst({
      where: eq(clientPackageSessions.id, sessionId),
      with: {
        packageItem: { columns: { serviceId: true } },
        clientPackage: { columns: { clientId: true, tenantId: true } },
      },
    });
    if (sess && sess.clientPackage?.tenantId === member.tenantId) {
      consumeSuppliesForPackageSession({
        tenantId: member.tenantId,
        sessionId,
        serviceId: sess.packageItem?.serviceId ?? null,
        clientId: sess.clientPackage?.clientId ?? null,
        overrides: input.supplyOverrides ?? null,
      }).catch((err) => console.error("[supplies] package session consume failed:", err));
    }
  }

  revalidatePath("/clients");
  return { success: true };
}

// ── Update client_package status ───────────────────────────────────────────

export async function updateClientPackageStatus(
  clientPackageId: string,
  status: "active" | "completed" | "cancelled" | "paused"
) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  await db
    .update(clientPackages)
    .set({ status, updatedAt: new Date() })
    .where(
      and(
        eq(clientPackages.id, clientPackageId),
        eq(clientPackages.tenantId, member.tenantId)
      )
    );

  revalidatePath("/clients");
  return { success: true };
}

// ── Edit a client_package (fechas, total, estado) ──────────────────────────

/**
 * Edita un paquete ya asignado: fecha de compra, vencimiento, total acordado y
 * estado. Todos los campos son opcionales — solo se actualiza lo que llega.
 * El total no puede quedar por debajo de lo ya abonado (dejaría saldo negativo).
 */
export async function updateClientPackage(
  clientPackageId: string,
  input: {
    paidCents?: number;
    purchasedAt?: string; // YYYY-MM-DD
    expiresAt?: string | null; // null/"" = sin vencimiento
    status?: "active" | "completed" | "cancelled" | "paused";
  },
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  const parsed = updateClientPackageSchema.safeParse(input);
  if (!parsed.success) return { error: "Datos inválidos" };
  const { paidCents, purchasedAt, expiresAt, status } = parsed.data;

  const cp = await db.query.clientPackages.findFirst({
    where: and(eq(clientPackages.id, clientPackageId), eq(clientPackages.tenantId, member.tenantId)),
    columns: { id: true },
    with: { products: { columns: { qty: true, unitPriceCents: true, paidAt: true } } },
  });
  if (!cp) return { error: "Paquete no encontrado" };

  const set: Record<string, unknown> = { updatedAt: new Date() };

  if (paidCents !== undefined) {
    // El total del tratamiento + productos no puede ser menor a lo ya recibido
    // (abonos registrados + productos ya marcados como pagados).
    const [agg] = await db
      .select({ abonado: sql<number>`coalesce(sum(${packagePayments.amountCents}), 0)` })
      .from(packagePayments)
      .where(eq(packagePayments.clientPackageId, cp.id));
    const abonado = Number(agg?.abonado ?? 0);
    const productsTotal = (cp.products ?? []).reduce((s, p) => s + p.qty * p.unitPriceCents, 0);
    const paidProductsTotal = (cp.products ?? [])
      .filter((p) => p.paidAt)
      .reduce((s, p) => s + p.qty * p.unitPriceCents, 0);
    if (paidCents + productsTotal < abonado + paidProductsTotal) {
      return { error: "El total no puede ser menor a lo ya abonado." };
    }
    set.paidCents = paidCents;
  }

  if (purchasedAt !== undefined) {
    const d = ymdToNoonUtc(purchasedAt);
    if (!d) return { error: "Fecha de compra inválida" };
    set.purchasedAt = d;
  }

  if (expiresAt !== undefined) {
    if (expiresAt) {
      const d = ymdToNoonUtc(expiresAt);
      if (!d) return { error: "Fecha de vencimiento inválida" };
      set.expiresAt = d;
    } else {
      set.expiresAt = null; // sin vencimiento
    }
  }

  if (status !== undefined) set.status = status;

  await db
    .update(clientPackages)
    .set(set)
    .where(and(eq(clientPackages.id, clientPackageId), eq(clientPackages.tenantId, member.tenantId)));

  revalidatePath("/clients");
  revalidatePath("/reports/cash");
  return { success: true };
}

// ── Assign service sessions directly to client (without a formal package) ──

export async function assignServiceToClient(formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  const clientId = formData.get("clientId") as string;
  const serviceId = formData.get("serviceId") as string;
  const totalSessions = parseInt(formData.get("totalSessions") as string, 10);
  const paidCents = parseInt(formData.get("paidCents") as string, 10);
  const expiresAtRaw = formData.get("expiresAt") as string | null;

  if (!clientId || !serviceId || isNaN(totalSessions) || totalSessions < 1) {
    return { error: "Datos inválidos" };
  }

  const svc = await db.query.services.findFirst({
    where: and(eq(services.id, serviceId), eq(services.tenantId, member.tenantId)),
    columns: { id: true, name: true, priceCents: true },
  });
  if (!svc) return { error: "Servicio no encontrado" };

  // Ephemeral package for this service
  const pkgRows = await db
    .insert(servicePackages)
    .values({
      tenantId: member.tenantId,
      name: svc.name,
      priceCents: isNaN(paidCents) ? 0 : paidCents,
      isPromotion: false,
      isActive: true,
    })
    .returning({ id: servicePackages.id });

  const pkg = pkgRows[0];
  if (!pkg) return { error: "Error al crear registro" };

  const itemRows = await db
    .insert(packageItems)
    .values({ packageId: pkg.id, serviceId: svc.id, sessions: totalSessions })
    .returning({ id: packageItems.id });

  const item = itemRows[0];
  if (!item) return { error: "Error al crear ítem" };

  const cpRows = await db
    .insert(clientPackages)
    .values({
      tenantId: member.tenantId,
      clientId,
      packageId: pkg.id,
      paidCents: isNaN(paidCents) ? 0 : paidCents,
      status: "active",
      expiresAt: expiresAtRaw ? new Date(expiresAtRaw) : null,
    })
    .returning({ id: clientPackages.id });

  const cp = cpRows[0];
  if (!cp) return { error: "Error al asignar" };

  await db.insert(clientPackageSessions).values(
    Array.from({ length: totalSessions }, (_, i) => ({
      clientPackageId: cp.id,
      packageItemId: item.id,
      sessionNumber: i + 1,
      status: "pending" as const,
    }))
  );

  revalidatePath(`/clients/${clientId}`);
  return { success: true };
}

// ── Register next pending session (one-click) ──────────────────────────────

export async function registerNextSession(
  clientPackageId: string,
  supplyOverrides?: { supplyId: string; qty: number }[] | null,
) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  const nextSession = await db.query.clientPackageSessions.findFirst({
    where: and(
      eq(clientPackageSessions.clientPackageId, clientPackageId),
      eq(clientPackageSessions.status, "pending")
    ),
    orderBy: (t, { asc }) => [asc(t.sessionNumber)],
    with: {
      packageItem: { columns: { serviceId: true } },
      clientPackage: { columns: { clientId: true } },
    },
  });

  if (!nextSession) return { error: "No hay sesiones pendientes" };

  await db
    .update(clientPackageSessions)
    .set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
    .where(eq(clientPackageSessions.id, nextSession.id));

  // Consumo automático de insumos del servicio de esta sesión (fire-and-forget).
  consumeSuppliesForPackageSession({
    tenantId: member.tenantId,
    sessionId: nextSession.id,
    serviceId: nextSession.packageItem?.serviceId ?? null,
    clientId: nextSession.clientPackage?.clientId ?? null,
    overrides: supplyOverrides ?? null,
  }).catch((err) => console.error("[supplies] package session consume failed:", err));

  // Auto-complete package if all sessions done
  const remaining = await db.query.clientPackageSessions.findFirst({
    where: and(
      eq(clientPackageSessions.clientPackageId, clientPackageId),
      eq(clientPackageSessions.status, "pending")
    ),
  });
  if (!remaining) {
    await db
      .update(clientPackages)
      .set({ status: "completed", updatedAt: new Date() })
      .where(eq(clientPackages.id, clientPackageId));
  }

  revalidatePath("/clients");
  return { success: true, sessionNumber: nextSession.sessionNumber };
}

export async function addProductToClientPackage(input: {
  clientPackageId: string;
  productId: string | null;
  name: string;
  qty: number;
  unitPriceCents: number;
  notes?: string | null;
}) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  // Verify the clientPackage belongs to this tenant
  const cp = await db.query.clientPackages.findFirst({
    where: and(eq(clientPackages.id, input.clientPackageId), eq(clientPackages.tenantId, member.tenantId)),
    columns: { id: true },
  });
  if (!cp) return { error: "Paquete no encontrado" };

  const qty = Math.max(1, Math.trunc(input.qty));

  await db.transaction(async (tx) => {
    await tx.insert(clientPackageProducts).values({
      clientPackageId: input.clientPackageId,
      productId: input.productId,
      name: input.name.trim(),
      qty,
      unitPriceCents: Math.max(0, Math.trunc(input.unitPriceCents)),
      notes: input.notes || null,
    });

    if (input.productId) {
      await tx
        .update(products)
        .set({ stockQty: sql`stock_qty - ${qty}` })
        .where(and(eq(products.id, input.productId), eq(products.tenantId, member.tenantId)));

      await tx.insert(stockMovements).values({
        tenantId: member.tenantId,
        productId: input.productId,
        qtyDelta: -qty,
        reason: "sale",
        refType: "client_package",
        refId: input.clientPackageId,
        createdBy: member.userId,
      });
    }
  });

  revalidatePath("/clients");
  return { success: true };
}

/**
 * Edita una línea de producto del paquete (nombre, cantidad, precio, nota).
 * Si la línea viene del catálogo, ajusta el stock por la diferencia de cantidad.
 */
export async function updateClientPackageProduct(input: {
  productLineId: string;
  name: string;
  qty: number;
  unitPriceCents: number;
  notes?: string | null;
}): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  const line = await db.query.clientPackageProducts.findFirst({
    where: and(
      eq(clientPackageProducts.id, input.productLineId),
      inArray(
        clientPackageProducts.clientPackageId,
        db.select({ id: clientPackages.id }).from(clientPackages).where(eq(clientPackages.tenantId, member.tenantId)),
      ),
    ),
    columns: { id: true, productId: true, qty: true, clientPackageId: true },
  });
  if (!line) return { error: "Producto no encontrado" };

  const name = input.name.trim();
  if (!name) return { error: "El nombre es requerido" };
  const qty = Math.max(1, Math.trunc(input.qty));
  const unitPriceCents = Math.max(0, Math.trunc(input.unitPriceCents));
  const delta = qty - line.qty; // + = se consume más stock

  await db.transaction(async (tx) => {
    await tx
      .update(clientPackageProducts)
      .set({ name, qty, unitPriceCents, notes: input.notes?.trim() || null })
      .where(eq(clientPackageProducts.id, line.id));

    if (line.productId && delta !== 0) {
      await tx
        .update(products)
        .set({ stockQty: sql`stock_qty - ${delta}` })
        .where(and(eq(products.id, line.productId), eq(products.tenantId, member.tenantId)));

      await tx.insert(stockMovements).values({
        tenantId: member.tenantId,
        productId: line.productId,
        qtyDelta: -delta,
        reason: delta > 0 ? "sale" : "return",
        refType: "client_package",
        refId: line.clientPackageId,
        createdBy: member.userId,
      });
    }
  });

  revalidatePath("/clients");
  revalidatePath("/clients/[id]", "page");
  revalidatePath("/pos/cierre");
  revalidatePath("/reports");
  revalidatePath("/reports/sales");
  revalidatePath("/reports/cash");
  revalidatePath("/accounting/dashboard");
  return { success: true };
}

export async function removeClientPackageProduct(productLineId: string) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  const line = await db.query.clientPackageProducts.findFirst({
    where: and(
      eq(clientPackageProducts.id, productLineId),
      inArray(
        clientPackageProducts.clientPackageId,
        db.select({ id: clientPackages.id }).from(clientPackages).where(eq(clientPackages.tenantId, member.tenantId)),
      ),
    ),
    columns: { id: true, productId: true, qty: true, clientPackageId: true },
  });
  if (!line) return { error: "No encontrado" };

  await db.transaction(async (tx) => {
    await tx.delete(clientPackageProducts).where(eq(clientPackageProducts.id, productLineId));

    if (line.productId) {
      await tx
        .update(products)
        .set({ stockQty: sql`stock_qty + ${line.qty}` })
        .where(and(eq(products.id, line.productId), eq(products.tenantId, member.tenantId)));

      await tx.insert(stockMovements).values({
        tenantId: member.tenantId,
        productId: line.productId,
        qtyDelta: line.qty,
        reason: "return",
        refType: "client_package",
        refId: line.clientPackageId,
        createdBy: member.userId,
      });
    }
  });

  revalidatePath("/clients");
  revalidatePath("/clients/[id]", "page");
  revalidatePath("/pos/cierre");
  revalidatePath("/reports");
  revalidatePath("/reports/sales");
  revalidatePath("/reports/cash");
  revalidatePath("/accounting/dashboard");
}

export async function toggleClientPackageProductPaid(productLineId: string, paid: boolean) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  await db
    .update(clientPackageProducts)
    .set({ paidAt: paid ? new Date() : null })
    .where(
      and(
        eq(clientPackageProducts.id, productLineId),
        inArray(
          clientPackageProducts.clientPackageId,
          db.select({ id: clientPackages.id }).from(clientPackages).where(eq(clientPackages.tenantId, member.tenantId)),
        ),
      ),
    );

  revalidatePath("/clients");
  revalidatePath("/clients/[id]", "page");
  revalidatePath("/pos/cierre");
  revalidatePath("/reports");
  revalidatePath("/reports/sales");
  revalidatePath("/reports/cash");
  revalidatePath("/accounting/dashboard");
}

export async function deleteClientPackage(packageId: string) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Solo el dueño o un admin puede hacer esto." };

  await db
    .delete(clientPackages)
    .where(and(eq(clientPackages.id, packageId), eq(clientPackages.tenantId, member.tenantId)));

  revalidatePath("/clients");
}

/**
 * Agrega sesiones extra a un ítem ya asignado (p. ej. el cliente compra 2
 * sesiones más de un tratamiento de 8). No toca el ítem de la plantilla
 * (`packageItems.sessions`), que es compartido por todos los clientes que
 * hayan comprado ese paquete — solo agrega filas de sesión numeradas a
 * partir de la última existente, igual que la siembra inicial en
 * `assignPackageToClient`.
 */
export async function addSessionsToClientPackageItem(
  clientPackageId: string,
  packageItemId: string,
  extraSessions: number,
): Promise<{ success: true } | { error: string }> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };

  const extra = Math.trunc(extraSessions);
  if (!Number.isFinite(extra) || extra < 1 || extra > 100) {
    return { error: "La cantidad de sesiones debe estar entre 1 y 100." };
  }

  const cp = await db.query.clientPackages.findFirst({
    where: and(eq(clientPackages.id, clientPackageId), eq(clientPackages.tenantId, member.tenantId)),
    columns: { id: true },
  });
  if (!cp) return { error: "Paquete no encontrado" };

  const [agg] = await db
    .select({ maxNumber: sql<number>`coalesce(max(${clientPackageSessions.sessionNumber}), 0)` })
    .from(clientPackageSessions)
    .where(
      and(
        eq(clientPackageSessions.clientPackageId, clientPackageId),
        eq(clientPackageSessions.packageItemId, packageItemId),
      ),
    );
  const maxNumber = Number(agg?.maxNumber ?? 0);
  if (maxNumber === 0) return { error: "El ítem no pertenece a este paquete." };

  const rows = Array.from({ length: extra }, (_, i) => ({
    clientPackageId,
    packageItemId,
    sessionNumber: maxNumber + i + 1,
    status: "pending" as const,
  }));
  await db.insert(clientPackageSessions).values(rows);

  // Si el paquete ya estaba completado, las sesiones nuevas lo reabren.
  await db
    .update(clientPackages)
    .set({ status: "active" })
    .where(and(eq(clientPackages.id, clientPackageId), eq(clientPackages.status, "completed")));

  revalidatePath("/clients");
  return { success: true };
}

export async function deleteClientPackageSession(sessionId: string) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Solo el dueño o un admin puede hacer esto." };

  await db.delete(clientPackageSessions).where(
    and(
      eq(clientPackageSessions.id, sessionId),
      inArray(
        clientPackageSessions.clientPackageId,
        db.select({ id: clientPackages.id }).from(clientPackages).where(eq(clientPackages.tenantId, member.tenantId)),
      ),
    ),
  );

  revalidatePath("/clients");
}
