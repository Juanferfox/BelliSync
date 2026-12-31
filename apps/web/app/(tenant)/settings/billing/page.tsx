import { db, tenantSubscriptions } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button } from "@/lib/primereact";
import {
  PageMain,
  PageHeader,
  PageContainer,
} from "@/components/prime/form-layout";
import { UpgradeButton, CancelSubscriptionButton } from "./billing-upgrade-button";
import { hasActiveAccess } from "@/lib/subscription";

const PLANS = [
  {
    id: "starter",
    name: "Starter",
    price: "$79.900",
    badge: "Para empezar",
    featured: false,
    description: "Para emprendedores independientes, barberos o esteticistas.",
    features: [
      "1 sede",
      "Hasta 3 miembros del staff",
      "Clientes ilimitados",
      "Reservas ilimitadas",
      "Agenda y calendario",
      "CRM básico",
      "Formularios personalizados",
      "POS e inventario",
      "Reportes básicos",
      "Soporte por email",
    ],
  },
  {
    id: "plus",
    name: "Plus",
    price: "$159.900",
    badge: "Más popular",
    featured: true,
    description: "Para spas, salones o clínicas medianas con equipo de trabajo.",
    features: [
      "Hasta 3 sedes",
      "Hasta 15 miembros del staff",
      "Todo lo incluido en Starter",
      "Comisiones",
      "Cierre de caja",
      "Contabilidad y gastos",
      "WhatsApp para confirmación de cita",
      "Exportar a Excel",
      "Recursos: salas y equipos",
      "Soporte por email + chat",
    ],
  },
  {
    id: "extra",
    name: "Scale",
    price: "$299.900",
    badge: "Escala avanzada",
    featured: false,
    description: "Para cadenas, clínicas grandes, franquicias o marcas avanzadas.",
    features: [
      "Sedes ilimitadas",
      "Staff ilimitado",
      "Todo lo incluido en Plus",
      "Dominio personalizado",
      "White label",
      "PWA personalizada",
      "Importar clientes desde Excel",
      "Audit trail completo",
      "Acceso API próximamente",
      "Soporte dedicado + WhatsApp",
    ],
  },
] as const;

export default async function BillingPage() {
  const ctx = await requireTenantAccess();

  const [locale, sub] = await Promise.all([
    getLocale(),
    db.query.tenantSubscriptions.findFirst({
      where: eq(tenantSubscriptions.tenantId, ctx.tenantId),
    }),
  ]);
  const t = getT(locale);

  const currentPlan = sub?.plan ?? "starter";
  const trialEnds = sub?.trialEndsAt;
  const daysLeft = trialEnds
    ? Math.ceil((trialEnds.getTime() - Date.now()) / 86400000)
    : 0;
  const isTrial = sub?.status === "trialing" && daysLeft > 0;
  const currentPlanData = PLANS.find((p) => p.id === currentPlan);
  const blocked = !hasActiveAccess(sub ?? null);
  const paidPeriodEnd = sub?.currentPeriodEnd
    ? new Date(`${sub.currentPeriodEnd}T12:00:00Z`).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" })
    : "";
  const canCancel = !!sub?.mpPreapprovalId && sub.status === "active" && !sub.cancelAtPeriodEnd && !blocked;
  const statusLabel = sub?.cancelAtPeriodEnd && sub.status === "active"
    ? `Cancelada · acceso hasta ${paidPeriodEnd}`
    : sub?.status === "active" ? "Activo"
    : sub?.status === "paused" ? "Pausado"
    : sub?.status === "cancelled" ? "Cancelado"
    : sub?.status === "trialing" ? "Prueba vencida"
    : (sub?.status ?? "—");

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={t("billing.title")} subtitle={t("billing.subtitle")} />

        <div className="mt-6 space-y-8">

          {/* ── Banner de acceso bloqueado ── */}
          {blocked && (
            <div
              className="rounded-[20px] px-5 py-4"
              style={{
                border: "1px solid color-mix(in srgb, #f97316 35%, transparent)",
                background: "color-mix(in srgb, #f97316 8%, var(--surface-section))",
              }}
            >
              <p className="m-0 text-sm font-bold" style={{ color: "#ea580c" }}>
                Tu acceso está pausado
              </p>
              <p className="m-0 mt-1 text-sm" style={{ color: "var(--landing-body)" }}>
                {sub?.status === "trialing"
                  ? "Tu periodo de prueba terminó."
                  : sub?.status === "paused"
                    ? "Tu suscripción está pausada en Mercado Pago."
                    : sub?.status === "active" && sub.cancelAtPeriodEnd
                      ? "Tu suscripción cancelada llegó al fin del periodo pagado."
                      : sub?.status === "active"
                      ? "No recibimos el pago de tu suscripción."
                      : "Tu suscripción fue cancelada."}{" "}
                Elige un plan para reactivar el acceso a todas las funciones.
              </p>
            </div>
          )}

          {/* ── Plan actual ── */}
          <div
            className="relative overflow-hidden rounded-[28px] p-6"
            style={{
              border: "1px solid var(--landing-card-border)",
              background: "var(--landing-card-bg)",
              boxShadow: "var(--landing-card-shadow)",
            }}
          >
            <div
              className="absolute right-[-56px] top-[-56px] h-[160px] w-[160px] rounded-full"
              style={{ background: "var(--landing-card-orb)" }}
            />
            <div className="relative z-10">
              <p className="m-0 mb-4 text-sm font-bold uppercase tracking-widest" style={{ color: "var(--landing-body)" }}>
                {t("billing.current-plan")}
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="m-0 text-2xl font-extrabold capitalize" style={{ color: "var(--landing-heading)" }}>
                      {currentPlanData?.name ?? currentPlan} Plan
                    </h2>
                    <span
                      className="rounded-full px-3 py-1 text-xs font-bold capitalize"
                      style={{
                        backgroundColor: isTrial
                          ? "color-mix(in srgb, #f97316 14%, transparent)"
                          : "color-mix(in srgb, hsl(var(--primary)) 14%, transparent)",
                        color: isTrial ? "#ea580c" : "hsl(var(--primary))",
                        border: `1px solid ${isTrial ? "color-mix(in srgb, #f97316 30%, transparent)" : "color-mix(in srgb, hsl(var(--primary)) 30%, transparent)"}`,
                      }}
                    >
                      {isTrial
                        ? `Trial · ${daysLeft} ${t("billing.trial-days")}`
                        : statusLabel}
                    </span>
                  </div>
                  {currentPlanData && (
                    <p className="m-0 mt-1 text-sm" style={{ color: "var(--landing-body)" }}>
                      {currentPlanData.description}
                    </p>
                  )}
                </div>
                {canCancel && (
                  <CancelSubscriptionButton label={t("billing.cancel")} periodEnd={paidPeriodEnd} />
                )}
              </div>
            </div>
          </div>

          {/* ── Planes disponibles ── */}
          <div>
            <div className="mx-auto mb-8 max-w-3xl text-center">
              <span
                className="mb-4 inline-flex rounded-full px-3 py-2 text-sm font-bold"
                style={{
                  border: "1px solid var(--landing-badge-border)",
                  backgroundColor: "color-mix(in srgb, var(--surface-section) 75%, transparent)",
                  color: "var(--landing-heading)",
                }}
              >
                {t("billing.available-plans")}
              </span>
              <h2
                className="m-0 text-[2rem] font-extrabold leading-tight md:text-[2.7rem]"
                style={{ color: "var(--landing-heading)" }}
              >
                Elige el plan ideal para tu negocio
              </h2>
              <p className="m-0 mt-4 text-base leading-7 md:text-lg" style={{ color: "var(--landing-body)" }}>
                Paga mes a mes con Mercado Pago. Cancela cuando quieras.
              </p>
            </div>

            <div className="grid! grid-cols-1! gap-5 lg:grid-cols-3!" style={{ gridAutoRows: "1fr" }}>
              {PLANS.map((plan) => {
                // Si el acceso está bloqueado (cancelado/trial vencido), ningún
                // plan se marca como "actual": todas las tarjetas quedan
                // accionables para poder reactivar/elegir plan.
                const paidAndRenewing = !blocked && sub?.status === "active" && !sub.cancelAtPeriodEnd;
                const isCurrent = plan.id === currentPlan && paidAndRenewing;
                const isReactivate = plan.id === currentPlan && (blocked || !!sub?.cancelAtPeriodEnd);
                return (
                  <article
                    key={plan.id}
                    className="relative flex min-h-full flex-col overflow-hidden rounded-[28px] p-5 transition-all duration-300 hover:-translate-y-2"
                    style={{
                      border: isCurrent
                        ? "2px solid hsl(var(--primary))"
                        : plan.featured
                          ? "1px solid color-mix(in srgb, hsl(var(--primary)) 45%, transparent)"
                          : "1px solid var(--landing-card-border)",
                      background: plan.featured
                        ? "linear-gradient(145deg, color-mix(in srgb, hsl(var(--primary)) 8%, var(--surface-section)), var(--surface-section))"
                        : "var(--landing-card-bg)",
                      boxShadow: plan.featured
                        ? "0 24px 70px color-mix(in srgb, hsl(var(--primary)) 18%, transparent)"
                        : "var(--landing-card-shadow)",
                    }}
                  >
                    {plan.featured && (
                      <div
                        className="absolute right-[-48px] top-[-48px] h-[140px] w-[140px] rounded-full"
                        style={{ background: "var(--landing-card-orb)" }}
                      />
                    )}

                    <div className="relative z-10 flex flex-1 flex-col">
                      {/* Badge */}
                      <span
                        className="inline-flex self-start rounded-full px-3 py-1 text-xs font-bold"
                        style={{
                          backgroundColor: plan.featured
                            ? "color-mix(in srgb, hsl(var(--primary)) 14%, transparent)"
                            : "color-mix(in srgb, var(--surface-section) 80%, transparent)",
                          color: plan.featured ? "hsl(var(--primary))" : "var(--landing-body)",
                          border: "1px solid var(--landing-card-border)",
                        }}
                      >
                        {plan.badge}
                      </span>

                      {/* Name */}
                      <h3 className="m-0 mt-5 text-2xl font-extrabold" style={{ color: "var(--landing-heading)" }}>
                        {plan.name}
                      </h3>

                      {/* Description */}
                      <p className="m-0 mt-2 min-h-[48px] text-sm leading-6" style={{ color: "var(--landing-body)" }}>
                        {plan.description}
                      </p>

                      {/* Price */}
                      <div className="mt-6 flex items-end gap-1">
                        <span className="text-4xl font-extrabold" style={{ color: "var(--landing-heading)" }}>
                          {plan.price}
                        </span>
                        <span className="pb-1 text-sm font-semibold" style={{ color: "var(--landing-body)" }}>
                          COP/mes
                        </span>
                      </div>

                      {/* Features */}
                      <ul className="mt-6 grid! gap-3 p-0">
                        {plan.features.map((feature) => (
                          <li key={feature} className="flex list-none items-start gap-3">
                            <span
                              className="mt-0.5 grid! size-5 shrink-0 place-items-center rounded-full text-xs font-bold text-white"
                              style={{ backgroundImage: "var(--landing-icon-gradient)" }}
                            >
                              ✓
                            </span>
                            <span className="text-sm leading-6" style={{ color: "var(--landing-body)" }}>
                              {feature}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {/* CTA */}
                      <div className="relative z-10 mt-auto pt-6">
                        {isCurrent ? (
                          <Button
                            label={t("billing.current")}
                            outlined
                            disabled
                            className="w-full rounded-2xl py-3 font-extrabold"
                          />
                        ) : (
                          <UpgradeButton
                            planId={plan.id}
                            label={isReactivate ? t("billing.reactivate") : t("billing.upgrade")}
                            featured={plan.featured}
                            className="landing-cta w-full rounded-2xl py-3 font-extrabold"
                            style={
                              plan.featured
                                ? {
                                    backgroundImage: "var(--landing-icon-gradient)",
                                    boxShadow: "var(--landing-cta-shadow)",
                                  }
                                : undefined
                            }
                          />
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Footer note */}
            <div
              className="mt-6 rounded-[24px] px-5 py-5 text-center"
              style={{
                border: "1px solid var(--landing-card-border)",
                background: "var(--landing-card-bg)",
                boxShadow: "var(--landing-card-shadow)",
              }}
            >
              <p className="m-0 text-sm leading-6" style={{ color: "var(--landing-body)" }}>
                <strong style={{ color: "var(--landing-heading)" }}>Pago seguro con Mercado Pago.</strong>{" "}
                Al cambiar de plan serás redirigido para completar el pago. Puedes cancelar
                en cualquier momento desde esta página.
              </p>
            </div>
          </div>
        </div>
      </PageContainer>
    </PageMain>
  );
}
