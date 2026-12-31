import { EditProfileButton } from "../edit-profile-button";
import { notFound } from "next/navigation";
import Link from "next/link";
import {
  db, clients, clientForms, formTemplates, bookings, bookingServices,
  clientPackages, servicePackages, packageItems, services, orders, orderItems, products,
  supplies, supplyMovements,
} from "@vitalsync/db";
import { and, eq, desc, inArray, isNull } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button, Tag } from "@/lib/primereact";
import {
  PageMain,
  PageHeader,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";
import { formatPhoneDisplay } from "@/lib/countries";
import { calcAge } from "@/lib/date-utils";
import { FillFormButton } from "./fill-form-button";
import { SalesHistory } from "./sales-history";
import { getTenantMoney } from "@/lib/tenant-money";
import { AssignPackageDialog } from "@/components/packages/assign-package-dialog";
import { AssignServiceSessionsDialog } from "@/components/packages/assign-service-sessions-dialog";
import { ClientPackagesSection, EditClientPackageButton, type ClientPackageData } from "@/components/packages/client-packages-section";
import { formatMoney } from "@/lib/money";
import { qtyLabel, movementSourceLabel } from "@/lib/supplies-format";
import { ClientSupplyHistory } from "@/components/supplies/client-supply-history";

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const { currency } = await getTenantMoney(ctx.tenantId);
  const t = getT(await getLocale());

  const [client, templates, forms, clientPkgs, availablePkgs, availableServices] = await Promise.all([
    db.query.clients.findFirst({
      where: and(eq(clients.id, id), eq(clients.tenantId, ctx.tenantId)),
    }),
    db.query.formTemplates.findMany({
      where: and(
        eq(formTemplates.tenantId, ctx.tenantId),
        eq(formTemplates.active, true),
      ),
      orderBy: (t, { asc }) => [asc(t.name)],
      columns: { id: true, name: true, description: true },
    }),
    db.query.clientForms.findMany({
      where: and(
        eq(clientForms.tenantId, ctx.tenantId),
        eq(clientForms.clientId, id),
      ),
      // Los borradores no tienen `signedAt`; ordenamos por última edición
      // para que la historia en curso quede siempre arriba.
      orderBy: [desc(clientForms.updatedAt)],
      with: {
        template: { columns: { name: true, schemaVersion: true } },
      },
    }),
    // Client packages with full session trazabilidad
    db.query.clientPackages.findMany({
      where: and(
        eq(clientPackages.tenantId, ctx.tenantId),
        eq(clientPackages.clientId, id),
      ),
      orderBy: (t, { desc }) => [desc(t.purchasedAt)],
      with: {
        package: { columns: { name: true, promoLabel: true } },
        sessions: {
          with: {
            packageItem: {
              with: {
                service: { columns: { name: true } },
                product: { columns: { name: true } },
              },
            },
          },
          orderBy: (t, { asc }) => [asc(t.sessionNumber)],
        },
        payments: {
          orderBy: (t, { desc }) => [desc(t.paidAt)],
        },
        products: {
          orderBy: (t, { asc }) => [asc(t.createdAt)],
        },
      },
    }),
    // Available packages to assign
    db.query.servicePackages.findMany({
      where: and(
        eq(servicePackages.tenantId, ctx.tenantId),
        isNull(servicePackages.deletedAt),
        eq(servicePackages.isActive, true),
      ),
      orderBy: (t, { asc }) => [asc(t.name)],
      columns: { id: true, name: true, priceCents: true },
    }),
    // Active services (for direct session assignment)
    db.query.services.findMany({
      where: and(
        eq(services.tenantId, ctx.tenantId),
        isNull(services.deletedAt),
        eq(services.isActive, true),
      ),
      orderBy: (t, { asc }) => [asc(t.name)],
      columns: { id: true, name: true, sessions: true, priceCents: true },
    }),
  ]);

  // Insumos gastados en este cliente (kardex filtrado por clientId).
  const supplyRows = await db
    .select({
      id: supplyMovements.id,
      createdAt: supplyMovements.createdAt,
      delta: supplyMovements.delta,
      totalCostCents: supplyMovements.totalCostCents,
      note: supplyMovements.note,
      refType: supplyMovements.refType,
      refId: supplyMovements.refId,
      supplyId: supplies.id,
      supplyName: supplies.name,
      unit: supplies.unit,
      containerSize: supplies.containerSize,
      containerLabel: supplies.containerLabel,
      serviceName: services.name,
    })
    .from(supplyMovements)
    .innerJoin(supplies, eq(supplyMovements.supplyId, supplies.id))
    .leftJoin(services, eq(supplyMovements.serviceId, services.id))
    .where(
      and(
        eq(supplyMovements.tenantId, ctx.tenantId),
        eq(supplyMovements.clientId, id),
        eq(supplyMovements.type, "consumption"),
      ),
    )
    .orderBy(desc(supplyMovements.createdAt));

  const fmtMoney = (cents: number) => formatMoney(cents, currency);

  const supplyMovementRows = supplyRows.map((r) => ({
    id: r.id,
    date: new Date(r.createdAt).toLocaleDateString("es-CO", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
    supplyName: r.supplyName,
    // El delta de un consumo es negativo; se muestra en positivo.
    qtyLabel: qtyLabel(
      Math.abs(Number(r.delta)),
      r.unit,
      r.containerSize ? Number(r.containerSize) : null,
      r.containerLabel,
    ),
    serviceName: r.serviceName,
    sourceLabel: movementSourceLabel(r.refType),
    // "—" distingue "sin costo cargado" de un costo real de $0.
    costLabel: r.totalCostCents == null ? "—" : fmtMoney(r.totalCostCents),
    note: r.note,
  }));

  const supplyTotals = (() => {
    const acc = new Map<
      string,
      { name: string; qty: number; unit: string; size: number | null; label: string | null }
    >();
    for (const r of supplyRows) {
      const prev = acc.get(r.supplyId);
      const qty = Math.abs(Number(r.delta));
      if (prev) prev.qty += qty;
      else
        acc.set(r.supplyId, {
          name: r.supplyName,
          qty,
          unit: r.unit,
          size: r.containerSize ? Number(r.containerSize) : null,
          label: r.containerLabel,
        });
    }
    return [...acc.entries()]
      .map(([supplyId, v]) => ({
        supplyId,
        name: v.name,
        qtyLabel: qtyLabel(v.qty, v.unit, v.size, v.label),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  })();

  /**
   * Costo de insumos agrupado por paquete. La atribución sale sola del kardex:
   * un consumo de sesión trae `refType='client_package_session'` y `refId` =
   * la sesión, que ya sabemos a qué paquete pertenece.
   *
   * `totalCostCents` es null cuando el insumo no tiene precio cargado. Eso NO
   * es costo cero: se cuenta aparte para poder avisar que el número está
   * incompleto en vez de mostrar un margen falsamente bueno.
   */
  const sessionToPackage = new Map<string, (typeof clientPkgs)[number]>();
  for (const cp of clientPkgs) {
    for (const s of cp.sessions) sessionToPackage.set(s.id, cp);
  }

  const packageCostRows = (() => {
    const acc = new Map<
      string,
      { name: string; paidCents: number; costCents: number; unpriced: number; movements: number }
    >();

    for (const r of supplyRows) {
      if (r.refType !== "client_package_session" || !r.refId) continue;
      const cp = sessionToPackage.get(r.refId);
      if (!cp) continue;

      const entry = acc.get(cp.id) ?? {
        name: cp.package?.name ?? "Paquete",
        paidCents: cp.paidCents,
        costCents: 0,
        unpriced: 0,
        movements: 0,
      };
      entry.movements += 1;
      if (r.totalCostCents == null) entry.unpriced += 1;
      else entry.costCents += r.totalCostCents;
      acc.set(cp.id, entry);
    }

    return [...acc.entries()].map(([clientPackageId, v]) => ({
      clientPackageId,
      name: v.name,
      paidLabel: fmtMoney(v.paidCents),
      costLabel: fmtMoney(v.costCents),
      marginLabel: fmtMoney(v.paidCents - v.costCents),
      // Qué porción del precio cobrado se fue en insumos: el número que dice
      // si cabe otro insumo más o si ya se está comiendo la ganancia.
      pct: v.paidCents > 0 ? Math.round((v.costCents / v.paidCents) * 100) : null,
      unpriced: v.unpriced,
    }));
  })();

  const supplyTotalCostCents = supplyRows.reduce((a, r) => a + (r.totalCostCents ?? 0), 0);
  const supplyUnpricedCount = supplyRows.filter((r) => r.totalCostCents == null).length;

  const productCatalog = await db.query.products.findMany({
    where: eq(products.tenantId, ctx.tenantId),
    columns: { id: true, name: true, priceCents: true },
    orderBy: (t, { asc }) => [asc(t.name)],
  });

  // Historial de ventas POS: órdenes cerradas vinculadas al cliente
  const closedOrders = await db.query.orders.findMany({
    where: and(
      eq(orders.tenantId, ctx.tenantId),
      eq(orders.clientId, id),
      eq(orders.status, "closed"),
    ),
    orderBy: [desc(orders.closedAt)],
    columns: { id: true, totalCents: true, closedAt: true },
  });

  const salesHistory = await (async () => {
    if (closedOrders.length === 0) return [];
    const orderIds = closedOrders.map((o) => o.id);
    const items = await db.query.orderItems.findMany({
      where: inArray(orderItems.orderId, orderIds),
      columns: { id: true, orderId: true, itemType: true, itemId: true, description: true, qty: true, totalCents: true },
    });

    // Resolve names for products and services
    const serviceIds = [...new Set(items.filter((i) => i.itemType === "service").map((i) => i.itemId!).filter(Boolean))];
    const productIds = [...new Set(items.filter((i) => i.itemType === "product").map((i) => i.itemId!).filter(Boolean))];

    const [svcRows, prodRows] = await Promise.all([
      serviceIds.length > 0
        ? db.query.services.findMany({ where: inArray(services.id, serviceIds), columns: { id: true, name: true } })
        : [],
      productIds.length > 0
        ? db.query.products.findMany({ where: inArray(products.id, productIds), columns: { id: true, name: true } })
        : [],
    ]);

    const svcMap = new Map(svcRows.map((s) => [s.id, s.name]));
    const prodMap = new Map(prodRows.map((p) => [p.id, p.name]));

    return closedOrders.map((order) => ({
      id: order.id,
      closedAt: order.closedAt,
      totalCents: order.totalCents,
      items: items
        .filter((i) => i.orderId === order.id)
        .map((i) => ({
          id: i.id,
          itemType: i.itemType,
          itemName:
            i.itemType === "custom"
              ? (i.description ?? "Venta personalizada")
              : i.itemType === "service"
                ? (svcMap.get(i.itemId ?? "") ?? "Servicio eliminado")
                : (prodMap.get(i.itemId ?? "") ?? "Producto eliminado"),
          qty: i.qty,
          totalCents: i.totalCents,
        })),
    }));
  })();

  // Servicios realizados: bookings completados del cliente
  const completedBookings = await db.query.bookings.findMany({
    where: and(
      eq(bookings.tenantId, ctx.tenantId),
      eq(bookings.clientId, id),
      eq(bookings.status, "completed"),
    ),
    columns: { id: true },
  });

  let servicesHistory: string[] = [];
  if (completedBookings.length > 0) {
    const bookingIds = completedBookings.map((b) => b.id);
    const bsRows = await db.query.bookingServices.findMany({
      where: inArray(bookingServices.bookingId, bookingIds),
      with: { service: { columns: { name: true } } },
    });
    const seen = new Set<string>();
    for (const bs of bsRows) {
      const name = bs.service?.name;
      if (name && !seen.has(name)) {
        seen.add(name);
        servicesHistory.push(name);
      }
    }
  }

  if (!client) return notFound();

  // Map client packages to component format
  const clientPackageData: ClientPackageData[] = clientPkgs.map((cp) => {
    // Group sessions by packageItemId
    const itemMap = new Map<string, ClientPackageData["items"][number]>();
    for (const sess of cp.sessions) {
      const itemId = sess.packageItemId;
      if (!itemMap.has(itemId)) {
        itemMap.set(itemId, {
          id: itemId,
          sessions: sess.packageItem.sessions,
          serviceName: sess.packageItem.service?.name ?? null,
          productName: sess.packageItem.product?.name ?? null,
          sessionRows: [],
        });
      }
      const item = itemMap.get(itemId)!;
      item.sessionRows.push({
        id: sess.id,
        sessionNumber: sess.sessionNumber,
        status: sess.status as "pending" | "completed" | "skipped",
        completedAt: sess.completedAt,
        bookingId: sess.bookingId,
        notes: sess.notes,
      });
      // El total real es el conteo de filas de sesión (plantilla + extras
      // agregadas después), no el valor fijo de la plantilla del paquete.
      item.sessions = item.sessionRows.length;
    }
    const payments = cp.payments.map((p) => ({
      id: p.id,
      amountCents: p.amountCents,
      method: p.method,
      paidAt: p.paidAt,
      notes: p.notes,
    }));
    const abonadoCents = payments.reduce((sum, p) => sum + p.amountCents, 0);
    return {
      id: cp.id,
      packageName: cp.package.name,
      promoLabel: cp.package.promoLabel,
      paidCents: cp.paidCents, // total acordado del tratamiento
      abonadoCents,
      saldoCents: cp.paidCents - abonadoCents,
      payments,
      status: cp.status as "active" | "completed" | "cancelled" | "paused",
      purchasedAt: cp.purchasedAt,
      expiresAt: cp.expiresAt,
      items: Array.from(itemMap.values()),
      products: (cp.products ?? []).map((p) => ({
        id: p.id,
        productId: p.productId,
        name: p.name,
        qty: p.qty,
        unitPriceCents: p.unitPriceCents,
        paidAt: p.paidAt,
        notes: p.notes,
      })),
    };
  });

  const isPackageDone = (cp: ClientPackageData) => {
    const unpaidProductsTotalCents = cp.products
      .filter((p) => !p.paidAt)
      .reduce((s, p) => s + p.qty * p.unitPriceCents, 0);
    const grandSaldo = cp.paidCents + unpaidProductsTotalCents - cp.abonadoCents;
    return cp.status === "completed" && grandSaldo <= 0;
  };

  const activePackages = clientPackageData.filter((cp) => !isPackageDone(cp));
  const donePackages = clientPackageData.filter(isPackageDone);
  const fmt = (n: number) => formatMoney(n, currency);

  return (
    <PageMain>
      <PageContainer>
        <div className="mb-2">
          <Link href="/clients" className="text-sm font-medium text-primary no-underline">
            ← {t("common.back")}
          </Link>
        </div>

        <PageHeader title={client.name} subtitle={client.email ?? ""}
          actions={<EditProfileButton client={{ ...client, tags: client.tags ?? [] }} />} />

        <div className="mt-6 grid! grid-cols-1! gap-6 lg:grid-cols-3!">
          {/* Información del cliente */}
          <div className="lg:col-span-1!">
            <SectionCard title={t("common.info")}>
              <dl className="grid! gap-3 text-sm">
                {client.documentId && (
                  <div>
                    <dt className="text-xs text-color-secondary">N° Documento</dt>
                    <dd className="m-0 font-medium">{client.documentId}</dd>
                  </div>
                )}
                {client.dob && (
                  <div>
                    <dt className="text-xs text-color-secondary">Edad</dt>
                    <dd className="m-0 font-medium">
                      {calcAge(client.dob)} años
                      <span className="ml-2 text-xs text-color-secondary">
                        ({new Date(client.dob).toLocaleDateString("es-CO")})
                      </span>
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-color-secondary">{t("common.phone")}</dt>
                  <dd className="m-0 font-medium">
                    {client.phone
                      ? formatPhoneDisplay(client.phone, client.country ?? "CO")
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-color-secondary">{t("common.email")}</dt>
                  <dd className="m-0 font-medium">{client.email ?? "—"}</dd>
                </div>
                {(client.city || client.department) && (
                  <div>
                    <dt className="text-xs text-color-secondary">Ubicación</dt>
                    <dd className="m-0 font-medium">
                      {[client.city, client.department].filter(Boolean).join(", ")}
                    </dd>
                  </div>
                )}
                {client.neighborhood && (
                  <div>
                    <dt className="text-xs text-color-secondary">Barrio</dt>
                    <dd className="m-0 font-medium">{client.neighborhood}</dd>
                  </div>
                )}
                {client.address && (
                  <div>
                    <dt className="text-xs text-color-secondary">Dirección</dt>
                    <dd className="m-0 font-medium">{client.address}</dd>
                  </div>
                )}
                {servicesHistory.length > 0 && (
                  <div>
                    <dt className="text-xs text-color-secondary">Servicios realizados</dt>
                    <dd className="m-0 font-medium">{servicesHistory.join(", ")}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-color-secondary">{t("common.tags")}</dt>
                  <dd className="m-0 font-medium">
                    {client.tags && client.tags.length > 0
                      ? client.tags.join(", ")
                      : "—"}
                  </dd>
                </div>
                {client.notes && (
                  <div>
                    <dt className="text-xs text-color-secondary">{t("common.notes")}</dt>
                    <dd className="m-0 text-sm">{client.notes}</dd>
                  </div>
                )}
              </dl>
            </SectionCard>
          </div>

          {/* Paquetes del cliente */}
          <div className="lg:col-span-3!">
            <SectionCard
              title="Paquetes y sesiones"
              headerRight={
                <div className="flex gap-2 flex-wrap justify-end">
                  <AssignServiceSessionsDialog clientId={client.id} services={availableServices} />
                  <AssignPackageDialog clientId={client.id} packages={availablePkgs} />
                </div>
              }
            >
              <ClientPackagesSection clientPackages={activePackages} productCatalog={productCatalog} />
            </SectionCard>
          </div>

          {/* Historial de ventas POS + paquetes completados */}
          <div className="lg:col-span-3!">
            <SectionCard
              title="Historial de ventas"
              description="Órdenes POS y paquetes completados y pagados."
            >
              {donePackages.length > 0 && (
                <div className="mb-5 space-y-3">
                  <p className="m-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Paquetes completados
                  </p>
                  {donePackages.map((cp) => {
                    const productsTotalCents = cp.products.reduce((s, p) => s + p.qty * p.unitPriceCents, 0);
                    const grandTotal = cp.paidCents + productsTotalCents;
                    return (
                      <div key={cp.id} className="rounded-xl border border-border bg-card px-4 py-3">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-700">
                              Paquete
                            </span>
                            <span className="truncate text-sm font-semibold">{cp.packageName}</span>
                          </div>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className="text-sm font-bold text-primary">{fmt(grandTotal)}</span>
                            <EditClientPackageButton cp={cp} />
                          </span>
                        </div>
                        <p className="m-0 text-xs text-muted-foreground mb-2">
                          {new Date(cp.purchasedAt).toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" })}
                        </p>
                        <ul className="m-0 list-none p-0 space-y-1">
                          {cp.items.map((it) => (
                            <li key={it.id} className="flex items-center justify-between text-sm">
                              <span className="flex items-center gap-2">
                                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                                  Servicio
                                </span>
                                <span>{it.serviceName ?? it.productName ?? "Sesiones"}</span>
                                <span className="text-xs text-muted-foreground">×{it.sessions}</span>
                              </span>
                            </li>
                          ))}
                          {cp.products.map((p) => (
                            <li key={p.id} className="flex items-center justify-between text-sm">
                              <span className="flex items-center gap-2">
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                  Producto
                                </span>
                                <span>{p.qty > 1 ? `${p.qty}× ` : ""}{p.name}</span>
                              </span>
                              <span className="text-xs text-muted-foreground">{fmt(p.qty * p.unitPriceCents)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
              <SalesHistory sales={salesHistory} currency={currency} />
            </SectionCard>
          </div>

          {/* Insumos gastados en este cliente */}
          <div className="lg:col-span-2!">
            <SectionCard
              title={t("supplies.client-history-title")}
              description={t("supplies.client-history-desc")}
            >
              <ClientSupplyHistory
                totals={supplyTotals}
                movements={supplyMovementRows}
                packages={packageCostRows}
                totalCostLabel={fmtMoney(supplyTotalCostCents)}
                unpricedCount={supplyUnpricedCount}
                labels={{
                  empty: t("supplies.client-history-empty"),
                  totalsTitle: t("supplies.client-history-totals"),
                  detailTitle: t("supplies.client-history-detail"),
                  packagesTitle: t("supplies.cost-by-package"),
                  date: t("common.date"),
                  supply: t("supplies.supply"),
                  qty: t("supplies.qty"),
                  service: t("common.service"),
                  source: t("supplies.source"),
                  cost: t("supplies.cost"),
                  totalCost: t("supplies.total-cost"),
                  income: t("supplies.income"),
                  margin: t("supplies.margin"),
                  pctOfPrice: t("supplies.pct-of-price"),
                  unpricedWarning: t("supplies.unpriced-warning"),
                }}
              />
            </SectionCard>
          </div>

          {/* Formularios y consentimientos */}
          <div className="lg:col-span-2!">
            <SectionCard
              title={t("forms.client-forms-title")}
              description={t("forms.client-forms-desc")}
            >
              <FillFormButton
                clientId={client.id}
                templates={templates}
                labels={{
                  trigger: t("forms.fill-cta"),
                  dialogTitle: t("forms.pick-template"),
                  empty: t("forms.no-templates"),
                  cancel: t("common.cancel"),
                  openError: t("forms.open-error"),
                }}
              />

              <div className="mt-5 flex flex-column gap-2">
                {forms.length === 0 ? (
                  <p className="m-0 text-sm text-color-secondary">
                    {t("forms.no-forms-yet")}
                  </p>
                ) : (
                  forms.map((f) => (
                    <div
                      key={f.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="m-0 truncate text-sm font-bold">
                            {f.title ?? f.template?.name ?? "Formulario"}
                          </p>
                          {/* Las historias clínicas (v2) no se firman: son
                              documentos vivos, así que "Borrador" no aplica. */}
                          {f.template?.schemaVersion === 2 ? (
                            <Tag severity="info" value={t("forms.status-active")} />
                          ) : (
                            <Tag
                              severity={f.status === "signed" ? "success" : "warning"}
                              value={
                                f.status === "signed"
                                  ? t("forms.status-signed")
                                  : t("forms.status-draft")
                              }
                            />
                          )}
                        </div>
                        <p className="m-0 text-xs text-color-secondary">
                          {new Date(f.signedAt ?? f.updatedAt).toLocaleString("es-CO")}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Link href={`/clients/${client.id}/forms/${f.id}`} className="no-underline">
                          <Button
                            outlined
                            size="small"
                            icon={f.status === "signed" ? "pi pi-eye" : "pi pi-pencil"}
                            label={
                              f.status === "signed" ? t("common.view") : t("common.edit")
                            }
                          />
                        </Link>
                        {f.signatureUrl && (
                          <a
                            href={`/api/forms/${f.id}/view`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Button
                              outlined
                              size="small"
                              icon="pi pi-file-pdf"
                              label={t("forms.view-pdf")}
                            />
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </SectionCard>
          </div>
        </div>
      </PageContainer>
    </PageMain>
  );
}
