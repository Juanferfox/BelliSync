import { db, supplies, services, clients } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import {
  PageMain,
  PageHeader,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";
import { SupplyForm } from "./supply-form";
import { SuppliesTable, type SupplyRow } from "./supplies-table";
import { SupplyConsumptionForm } from "./supply-consumption-form";

export default async function SuppliesPage() {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const t = getT(await getLocale());

  const [supplyList, serviceList, clientList] = await Promise.all([
    db.query.supplies.findMany({
      where: eq(supplies.tenantId, ctx.tenantId),
      orderBy: (s, { asc }) => [asc(s.name)],
      with: {
        serviceLinks: {
          with: { service: { columns: { id: true, name: true } } },
        },
      },
    }),
    db.query.services.findMany({
      where: and(
        eq(services.tenantId, ctx.tenantId),
        eq(services.isActive, true),
        isNull(services.deletedAt),
      ),
      columns: { id: true, name: true },
      orderBy: (s, { asc }) => [asc(s.name)],
    }),
    db.query.clients.findMany({
      where: eq(clients.tenantId, ctx.tenantId),
      columns: { id: true, name: true },
      orderBy: (c, { asc }) => [asc(c.name)],
    }),
  ]);

  const rows: SupplyRow[] = supplyList.map((s) => ({
    id: s.id,
    name: s.name,
    unit: s.unit,
    containerLabel: s.containerLabel,
    containerSize: s.containerSize ? Number(s.containerSize) : null,
    stockQty: Number(s.stockQty),
    minStock: Number(s.minStock),
    costCents: s.costCents,
    isActive: s.isActive,
    links: s.serviceLinks.map((l) => ({
      serviceId: l.serviceId,
      serviceName: l.service?.name ?? "—",
      qtyPerService: Number(l.qtyPerService),
    })),
  }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader
          title={t("supplies.title")}
          subtitle={t("supplies.subtitle")}
        />

        <div className="mt-6 space-y-6">
          <SectionCard title={t("supplies.add")}>
            <SupplyForm />
          </SectionCard>

          <SectionCard
            title="Gasto de insumo"
            description="Registra un consumo manual: a qué servicio y cliente se aplicó. Descuenta del stock."
          >
            <SupplyConsumptionForm
              supplies={supplyList
                .filter((s) => s.isActive)
                .map((s) => ({
                  id: s.id,
                  name: s.name,
                  unit: s.unit,
                  containerLabel: s.containerLabel,
                  containerSize: s.containerSize ? Number(s.containerSize) : null,
                  stockQty: Number(s.stockQty),
                }))}
              services={serviceList.map((s) => ({ label: s.name, value: s.id }))}
              clients={clientList.map((c) => ({ label: c.name, value: c.id }))}
            />
          </SectionCard>

          <SectionCard
            title={t("supplies.registered")}
            description={`${rows.length} ${t("supplies.title").toLowerCase()}`}
            dividedHeader
            bodyClassName="p-0"
          >
            <div className="min-w-0 overflow-x-auto">
              <SuppliesTable
                rows={rows}
                services={serviceList.map((s) => ({ label: s.name, value: s.id }))}
              />
            </div>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
