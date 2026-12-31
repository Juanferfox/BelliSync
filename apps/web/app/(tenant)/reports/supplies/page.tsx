import { db, supplies, supplyMovements } from "@vitalsync/db";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import {
  PageMain,
  PageHeader,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";
import { ReportFilters } from "@/components/reports/report-filters";
import { ReportTable } from "@/components/reports/report-table";
import { StatCard } from "@/components/reports/stat-card";
import { parseReportRange } from "@/lib/reports";
import { getTenantMoney } from "@/lib/tenant-money";

const fmt = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 2 });

function qtyLabel(
  qty: number,
  unit: string,
  containerSize: number | null,
  containerLabel: string | null,
): string {
  const u = unit === "unidad" ? "und" : unit;
  const base = `${fmt(qty)} ${u}`;
  if (containerSize && containerSize > 0) {
    return `${base} (${fmt(qty / containerSize)} ${containerLabel || "envases"})`;
  }
  return base;
}

export default async function SuppliesReportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const { money: COP } = await getTenantMoney(ctx.tenantId);
  const sp = await searchParams;
  const range = parseReportRange(sp);

  const [supplyList, consumptionRows, movementDetail] = await Promise.all([
    db.query.supplies.findMany({
      where: eq(supplies.tenantId, ctx.tenantId),
      orderBy: (s, { asc }) => [asc(s.name)],
    }),
    // Consumo del periodo por insumo (solo movimientos de tipo consumo).
    db
      .select({
        supplyId: supplyMovements.supplyId,
        consumed: sql<number>`coalesce(sum(-${supplyMovements.delta}), 0)`,
        times: sql<number>`count(*)`,
        // Costo CONGELADO en el kardex al momento de cada salida.
        costCents: sql<number | null>`sum(${supplyMovements.totalCostCents})`,
        // Salidas cuyo insumo no tenía precio cargado: desconocido ≠ gratis.
        unpriced: sql<number>`count(*) filter (where ${supplyMovements.totalCostCents} is null)`,
      })
      .from(supplyMovements)
      .where(
        and(
          eq(supplyMovements.tenantId, ctx.tenantId),
          eq(supplyMovements.type, "consumption"),
          gte(supplyMovements.createdAt, range.fromUtc),
          lt(supplyMovements.createdAt, range.toUtc),
        ),
      )
      .groupBy(supplyMovements.supplyId),
    // Detalle de cada consumo: fecha, cliente, servicio, cantidad.
    db.query.supplyMovements.findMany({
      where: and(
        eq(supplyMovements.tenantId, ctx.tenantId),
        eq(supplyMovements.type, "consumption"),
        gte(supplyMovements.createdAt, range.fromUtc),
        lt(supplyMovements.createdAt, range.toUtc),
      ),
      orderBy: (m, { desc }) => [desc(m.createdAt)],
      with: {
        supply: { columns: { name: true, unit: true, containerSize: true, containerLabel: true } },
        client: { columns: { name: true } },
        service: { columns: { name: true } },
      },
    }),
  ]);

  const consumptionMap = new Map(
    consumptionRows.map((r) => [
      r.supplyId,
      {
        consumed: Number(r.consumed),
        times: Number(r.times),
        costCents: r.costCents == null ? null : Number(r.costCents),
        unpriced: Number(r.unpriced),
      },
    ]),
  );

  // ── Consumo + costo real ──────────────────────────────────────────────────
  // El costo sale del kardex (congelado en cada movimiento), NO del precio
  // actual del insumo: así esta cifra coincide con el costo por paquete de la
  // ficha del cliente y no se mueve sola al reajustar precios de proveedor.
  // Un insumo sin precio cargado deja el costo en null, que NO es cero: se
  // cuenta aparte y se avisa, en vez de enseñar un gasto falsamente bajo.
  let totalCostCents = 0;
  let unpricedMovements = 0;
  const consumptionTable = supplyList
    .map((s) => {
      const c = consumptionMap.get(s.id);
      if (!c || c.consumed <= 0) return null;
      const containerSize = s.containerSize ? Number(s.containerSize) : null;
      totalCostCents += c.costCents ?? 0;
      unpricedMovements += c.unpriced;
      return {
        insumo: s.name,
        consumido: qtyLabel(c.consumed, s.unit, containerSize, s.containerLabel),
        citas: c.times,
        costo: c.costCents ? COP(c.costCents) : "—",
        sinPrecio: c.unpriced > 0 ? String(c.unpriced) : "—",
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  // ── Detalle de consumos: fecha, cliente, servicio, cantidad, origen ───────
  const ORIGIN_LABEL: Record<string, string> = {
    booking: "Cita",
    order: "Venta POS",
    client_package_session: "Sesión de paquete",
    manual: "Gasto manual",
  };
  const detailTable = movementDetail.map((m) => {
    const containerSize = m.supply?.containerSize ? Number(m.supply.containerSize) : null;
    const qty = -Number(m.delta);
    return {
      costo: m.totalCostCents != null ? COP(m.totalCostCents) : "—",
      fecha: m.createdAt.toLocaleString("es-CO", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      insumo: m.supply?.name ?? "—",
      cantidad: qtyLabel(qty, m.supply?.unit ?? "unidad", containerSize, m.supply?.containerLabel ?? null),
      cliente: m.client?.name ?? "—",
      servicio: m.service?.name ?? "—",
      origen: ORIGIN_LABEL[m.refType ?? ""] ?? (m.bookingId ? "Cita" : "—"),
    };
  });

  // ── Stock actual / bajo mínimo ────────────────────────────────────────────
  const lowStock = supplyList.filter(
    (s) => s.isActive && Number(s.minStock) > 0 && Number(s.stockQty) <= Number(s.minStock),
  );

  const stockTable = supplyList.map((s) => {
    const containerSize = s.containerSize ? Number(s.containerSize) : null;
    return {
      insumo: s.name,
      stock: qtyLabel(Number(s.stockQty), s.unit, containerSize, s.containerLabel),
      minimo: qtyLabel(Number(s.minStock), s.unit, containerSize, s.containerLabel),
      estado: !s.isActive
        ? "Inactivo"
        : Number(s.minStock) > 0 && Number(s.stockQty) <= Number(s.minStock)
          ? "STOCK BAJO"
          : "OK",
    };
  });

  return (
    <PageMain>
      <PageContainer>
        <PageHeader
          title="Reporte de insumos"
          subtitle="Consumo del periodo, costo estimado y estado del stock."
        />

        <div className="mt-6 space-y-6">
          <SectionCard>
            <ReportFilters from={range.fromYmd} to={range.toYmd} />
          </SectionCard>

          <div className="grid! grid-cols-1! gap-3 sm:grid-cols-3!">
            <StatCard label="Insumos registrados" value={supplyList.length} icon="pi-box" />
            <StatCard
              label="Costo del consumo"
              value={totalCostCents > 0 ? COP(totalCostCents) : "—"}
              icon="pi-dollar"
              sub={
                unpricedMovements > 0
                  ? `${unpricedMovements} salida(s) sin precio: el gasto real es mayor`
                  : "Costo congelado al momento de cada salida"
              }
              tone={unpricedMovements > 0 ? "warning" : undefined}
            />
            <StatCard
              label="En stock bajo"
              value={lowStock.length}
              icon="pi-exclamation-triangle"
              tone={lowStock.length > 0 ? "danger" : "success"}
            />
          </div>

          <SectionCard
            title="Consumo del periodo"
            description="Por citas, sesiones de paquete, ventas POS y gastos manuales. Las salidas de un insumo sin precio cargado no suman costo."
            dividedHeader
            bodyClassName="p-0"
          >
            <div className="min-w-0 overflow-x-auto p-3">
              <ReportTable
                rows={consumptionTable}
                fileName="reporte-consumo-insumos"
                columns={[
                  { key: "insumo", header: "Insumo" },
                  { key: "consumido", header: "Consumido" },
                  { key: "citas", header: "Movimientos" },
                  { key: "costo", header: "Costo" },
                  { key: "sinPrecio", header: "Sin precio" },
                ]}
              />
            </div>
          </SectionCard>

          <SectionCard
            title="Detalle de consumos"
            description="Cada salida con su fecha, cliente, servicio y origen"
            dividedHeader
            bodyClassName="p-0"
          >
            <div className="min-w-0 overflow-x-auto p-3">
              <ReportTable
                rows={detailTable}
                fileName="reporte-detalle-consumos"
                columns={[
                  { key: "fecha", header: "Fecha" },
                  { key: "insumo", header: "Insumo" },
                  { key: "cantidad", header: "Cantidad" },
                  { key: "cliente", header: "Cliente" },
                  { key: "servicio", header: "Servicio" },
                  { key: "origen", header: "Origen" },
                  { key: "costo", header: "Costo" },
                ]}
              />
            </div>
          </SectionCard>

          <SectionCard title="Estado del stock" dividedHeader bodyClassName="p-0">
            <div className="min-w-0 overflow-x-auto p-3">
              <ReportTable
                rows={stockTable}
                fileName="reporte-stock-insumos"
                columns={[
                  { key: "insumo", header: "Insumo" },
                  { key: "stock", header: "Stock actual" },
                  { key: "minimo", header: "Mínimo" },
                  { key: "estado", header: "Estado" },
                ]}
              />
            </div>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
