import { db, commissions, commissionPeriods, staff } from "@vitalsync/db";
import { and, desc, eq, isNull } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button } from "@/lib/primereact";
import { Card } from "@/lib/primereact";
import { createPeriod, closePeriod, assignToPeriod } from "./actions";
import { getTenantMoney } from "@/lib/tenant-money";
import { ClosedPeriodsTable, OpenCommissionsTable } from "./comisiones-tables";
import { PrimeCalendarRangeField } from "@/components/prime/calendar-fields";
import {
  FilterGrid,
  FormField,
  PageMain,
} from "@/components/prime/form-layout";

export default async function ComisionesPage() {
  const ctx = await requireFeature("commissions");
  if (!ctx) return null;
  const { money: formatCOP } = await getTenantMoney(ctx.tenantId);
  const t = getT(await getLocale());

  const periods = await db
    .select()
    .from(commissionPeriods)
    .where(eq(commissionPeriods.tenantId, ctx.tenantId))
    .orderBy(desc(commissionPeriods.createdAt))
    .limit(10);

  const openPeriod = periods.find((p) => !p.closedAt);

  const staffMembers = await db
    .select({ id: staff.id, name: staff.name })
    .from(staff)
    .where(eq(staff.tenantId, ctx.tenantId));

  const periodCommissions = openPeriod
    ? await db
        .select()
        .from(commissions)
        .where(
          and(
            eq(commissions.periodId, openPeriod.id),
            eq(commissions.tenantId, ctx.tenantId),
          ),
        )
    : [];

  const staffCommissions = staffMembers.map((s) => {
    const rows = periodCommissions.filter((r) => r.staffId === s.id);
    return {
      staffId: s.id,
      name: s.name,
      count: rows.length,
      totalCents: rows.reduce((sum, r) => sum + r.amountCents, 0),
    };
  });

  const unassignedCount = openPeriod
    ? await db
        .select({ id: commissions.id })
        .from(commissions)
        .where(
          and(
            eq(commissions.tenantId, ctx.tenantId),
            isNull(commissions.periodId),
          ),
        )
        .then((r) => r.length)
    : 0;

  const openRows = staffCommissions
    .filter((s) => s.count > 0)
    .map((s) => ({
      staffId: s.staffId,
      name: s.name,
      count: s.count,
      totalLabel: formatCOP(s.totalCents),
    }));

  const closedRows = periods
    .filter((p) => p.closedAt)
    .map((p) => ({
      id: p.id,
      periodLabel: `${p.startDate?.toLocaleDateString("es-CO")} — ${p.endDate?.toLocaleDateString("es-CO")}`,
      closedAtLabel: p.closedAt?.toLocaleString("es-CO") ?? "-",
    }));

  return (
    <PageMain>
      <section className="w-full">
        <div className="mb-6">
          <h1 className="m-0 text-2xl font-extrabold text-900 md:text-3xl">
            Comisiones y liquidación
          </h1>

          <p className="m-0 mt-2 max-w-2xl text-sm leading-6 text-color-secondary md:text-base">
            Crea períodos, asigna comisiones pendientes y consulta liquidaciones
            cerradas.
          </p>
        </div>

        <div className="space-y-6">
          <Card
            className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)] backdrop-blur-xl"
            pt={{
              body: { className: "p-0" },
              content: { className: "p-0" },
            }}
          >
            <div className="px-4 py-5">
              <h2 className="m-0 text-lg font-extrabold text-900">
                Nuevo período
              </h2>

              <p className="m-0 mt-1 text-sm text-color-secondary">
                Selecciona un rango de fechas para iniciar una liquidación.
              </p>
            </div>

            <form
              action={createPeriod}
              className="grid! gap-4 px-5 pb-5 md:grid-cols-[minmax(0,1fr)_180px]!"
            >
              <FormField label="Rango">
                <PrimeCalendarRangeField
                  startName="startDate"
                  endName="endDate"
                  className="w-full"
                  placeholder="DD/MM/AAAA - DD/MM/AAAA"
                />
              </FormField>

              <div className="flex items-center mt-3">
                <Button type="submit" className="w-full rounded-xl font-bold">
                  Crear período
                </Button>
              </div>
            </form>
          </Card>

          {openPeriod && (
            <Card
              className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)] backdrop-blur-xl"
              pt={{
                body: { className: "p-0" },
                content: { className: "p-0" },
              }}
            >
              <div className="border-b border-border/70 px-5 py-5">
                <div className="grid! gap-4 lg:grid-cols-[minmax(0,1fr)_auto]! lg:items-center">
                  <div>
                    <h2 className="m-0 text-lg font-extrabold text-900">
                      Período abierto
                    </h2>

                    <p className="m-0 mt-1 text-sm text-color-secondary">
                      {openPeriod.startDate?.toLocaleDateString("es-CO")} —{" "}
                      {openPeriod.endDate?.toLocaleDateString("es-CO")}
                    </p>
                  </div>

                  <div className="grid! gap-2 sm:grid-cols-2!">
                    <form action={assignToPeriod.bind(null, openPeriod.id)}>
                      <Button
                        outlined
                        type="submit"
                        className="w-full rounded-xl font-bold"
                      >
                        Asignar pendientes ({unassignedCount})
                      </Button>
                    </form>

                    <form action={closePeriod.bind(null, openPeriod.id)}>
                      <Button
                        severity="danger"
                        type="submit"
                        className="w-full rounded-xl font-bold"
                      >
                        Cerrar período
                      </Button>
                    </form>
                  </div>
                </div>
              </div>

              <div className="min-w-0 overflow-x-auto">
                <OpenCommissionsTable rows={openRows} labels={{
                  staff: t("commissions.staff"),
                  count: "# " + t("commissions.title"),
                  total: t("common.total"),
                  empty: t("common.empty-table"),
                }} />
              </div>

              {openRows.length === 0 && (
                <p className="m-0 px-5 py-6 text-center text-sm text-color-secondary">
                  No hay comisiones asignadas a este período todavía.
                </p>
              )}
            </Card>
          )}

          <Card
            className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)] backdrop-blur-xl"
            pt={{
              body: { className: "p-0" },
              content: { className: "p-0" },
            }}
          >
            <div className="border-b border-border/70 px-5 py-5">
              <h2 className="m-0 text-lg font-extrabold text-900">
                Períodos cerrados
              </h2>

              <p className="m-0 mt-1 text-sm text-color-secondary">
                Historial de liquidaciones finalizadas.
              </p>
            </div>

            <div className="min-w-0 overflow-x-auto">
              <ClosedPeriodsTable rows={closedRows} labels={{
                period: t("commissions.period"),
                closedAt: t("common.closed-at"),
                empty: t("common.empty-table"),
              }} />
            </div>
          </Card>
        </div>
      </section>
    </PageMain>
  );
}
