import { db, tenants, locations, services, staff, staffServices } from "@vitalsync/db";
import { eq, and, isNull } from "drizzle-orm";
import { Steps, Message } from "@/lib/primereact";
import { DatePicker } from "@/components/booking/DatePicker";
import { getAvailableSlots } from "@/lib/booking/availability";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { MenuItem } from "@/lib/primereact";
import { formatMoney, getTenantCurrency, type CurrencyCode } from "@/lib/money";

// ── Shared shell ──────────────────────────────────────────────────────────────
function PageShell({
  tenantName,
  steps,
  activeIndex,
  children,
}: {
  tenantName: string;
  steps: MenuItem[];
  activeIndex: number;
  children: React.ReactNode;
}) {
  return (
    <main
      className="flex min-h-screen align-items-start justify-content-center px-3 py-6"
      style={{
        background:
          "radial-gradient(circle at top right, color-mix(in srgb, var(--primary-color) 10%, transparent), transparent 40%), var(--surface-ground)",
      }}
    >
      <div className="w-full" style={{ maxWidth: "52rem" }}>
        {/* Business header */}
        <div className="flex justify-content-center align-items-center gap-2 mb-5">
          <Image
            src="/brand/logo-color.png"
            alt={tenantName}
            width={32}
            height={32}
            className="h-8 w-auto"
            priority
          />
          <span className="text-xl font-extrabold text-color">{tenantName}</span>
        </div>

        {/* Steps */}
        <div
          className="border-round-2xl px-4 py-3 mb-4"
          style={{ background: "var(--surface-card)", border: "1px solid var(--surface-border)" }}
        >
          <Steps model={steps} activeIndex={activeIndex} readOnly />
        </div>

        {/* Content card */}
        <div
          className="border-round-2xl shadow-3 overflow-hidden"
          style={{ background: "var(--surface-card)", border: "1px solid var(--surface-border)" }}
        >
          {children}
        </div>

        {/* Footer */}
        <p className="text-center text-xs !text-color-secondary mt-4 m-0">
          Powered by{" "}
          <Link href="https://vitalsyncapp.cloud" className="text-primary no-underline font-medium">
            BelliSync
          </Link>
        </p>
      </div>
    </main>
  );
}

// ── Step header ───────────────────────────────────────────────────────────────
function StepHeader({
  icon,
  title,
  subtitle,
  backHref,
}: {
  icon: string;
  title: string;
  subtitle?: string;
  backHref?: string;
}) {
  return (
    <div
      className="px-5 py-4 flex align-items-center gap-3"
      style={{ borderBottom: "1px solid var(--surface-border)" }}
    >
      {backHref && (
        <Link
          href={backHref}
          className="flex align-items-center justify-content-center border-circle no-underline transition-all"
          style={{
            width: 32,
            height: 32,
            background: "var(--surface-ground)",
            color: "var(--text-color-secondary)",
            flexShrink: 0,
          }}
        >
          <span className="pi pi-arrow-left" style={{ fontSize: "0.75rem" }} />
        </Link>
      )}
      <span
        className="flex align-items-center justify-content-center border-circle"
        style={{
          width: 36,
          height: 36,
          background: "color-mix(in srgb, var(--primary-color) 15%, transparent)",
          flexShrink: 0,
        }}
      >
        <span className={`pi ${icon} text-primary`} style={{ fontSize: "0.9rem" }} />
      </span>
      <div>
        <p className="m-0 font-extrabold text-lg text-color">{title}</p>
        {subtitle && <p className="m-0 text-xs !text-color-secondary mt-0">{subtitle}</p>}
      </div>
    </div>
  );
}

// ── Format helpers ────────────────────────────────────────────────────────────
function formatPrice(cents: number, currency: CurrencyCode) {
  return formatMoney(cents, currency);
}

function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

// ── Main component ────────────────────────────────────────────────────────────
export default async function BookingWizard({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; location: string }>;
  searchParams: Promise<{ step?: string; service?: string; staff?: string; date?: string }>;
}) {
  const { slug, location: locationSlug } = await params;
  const sp = await searchParams;
  const step = sp.step ?? "service";
  const selectedService = sp.service;
  const selectedStaff = sp.staff;
  const selectedDate = sp.date ?? new Date().toISOString().split("T")[0]!;

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.slug, slug),
    columns: { id: true, name: true, settings: true },
  });
  if (!tenant) return notFound();
  const currency = getTenantCurrency(tenant.settings);

  const location = await db.query.locations.findFirst({
    where: and(
      eq(locations.tenantId, tenant.id),
      eq(locations.slug, locationSlug),
      isNull(locations.deletedAt),
    ),
    columns: { id: true, name: true },
  });
  if (!location) return notFound();

  const serviceList = await db
    .select({
      id: services.id,
      name: services.name,
      durationMinutes: services.durationMinutes,
      priceCents: services.priceCents,
      description: services.description,
    })
    .from(services)
    .where(
      and(eq(services.tenantId, tenant.id), eq(services.isActive, true), isNull(services.deletedAt))
    );

  const wizardSteps: MenuItem[] = [
    { label: "Servicio" },
    { label: "Profesional" },
    { label: "Horario" },
    { label: "Confirmar" },
  ];

  // ── Step 1: Service ────────────────────────────────────────────────────────
  if (step === "service" || !selectedService) {
    return (
      <PageShell tenantName={tenant.name} steps={wizardSteps} activeIndex={0}>
        <StepHeader icon="pi-sparkles" title="Elige un servicio" subtitle={location.name} />

        <div className="p-4">
          {serviceList.length === 0 && (
            <Message severity="info" text="No hay servicios disponibles." className="w-full" />
          )}

          <div className="flex flex-column gap-3">
            {serviceList.map((s) => (
              <Link
                key={s.id}
                href={`?step=staff&service=${s.id}`}
                className="no-underline"
              >
                <div
                  className="border-round-xl p-4 cursor-pointer transition-all"
                  style={{
                    border: "1.5px solid var(--surface-border)",
                    background: "var(--surface-card)",
                  }}
                >
                  <div className="flex align-items-start justify-content-between gap-3">
                    <div className="flex align-items-start gap-3 flex-1 min-w-0">
                      <span
                        className="flex align-items-center justify-content-center border-circle flex-shrink-0"
                        style={{
                          width: 40,
                          height: 40,
                          background: "color-mix(in srgb, var(--primary-color) 12%, transparent)",
                        }}
                      >
                        <span className="pi pi-star text-primary" style={{ fontSize: "0.9rem" }} />
                      </span>
                      <div className="min-w-0">
                        <p className="m-0 font-bold text-color text-base break-words">{s.name}</p>
                        {s.description && (
                          <p className="m-0 text-xs !text-color-secondary mt-1 line-clamp-2">
                            {s.description}
                          </p>
                        )}
                        <div className="flex align-items-center gap-2 mt-2">
                          <span
                            className="border-round-xl px-2 py-1 text-xs font-semibold whitespace-nowrap"
                            style={{
                              background: "var(--surface-ground)",
                              color: "var(--text-color-secondary)",
                            }}
                          >
                            <span className="pi pi-clock mr-1" style={{ fontSize: "0.65rem" }} />
                            {s.durationMinutes} min
                          </span>
                          {s.priceCents > 0 && (
                            <span
                              className="border-round-xl px-2 py-1 text-xs font-semibold whitespace-nowrap"
                              style={{
                                background: "color-mix(in srgb, var(--primary-color) 10%, transparent)",
                                color: "var(--primary-color)",
                              }}
                            >
                              {formatPrice(s.priceCents, currency)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span
                      className="flex align-items-center justify-content-center border-circle flex-shrink-0 mt-1"
                      style={{
                        width: 28,
                        height: 28,
                        background: "var(--surface-ground)",
                        color: "var(--text-color-secondary)",
                      }}
                    >
                      <span className="pi pi-chevron-right" style={{ fontSize: "0.65rem" }} />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </PageShell>
    );
  }

  // ── Step 2: Staff ──────────────────────────────────────────────────────────
  const staffList = await db
    .select({ id: staff.id, name: staff.name })
    .from(staff)
    .innerJoin(staffServices, eq(staff.id, staffServices.staffId))
    .where(
      and(
        eq(staff.tenantId, tenant.id),
        eq(staffServices.serviceId, selectedService),
        eq(staff.isActive, true),
        isNull(staff.deletedAt),
      )
    );

  if (step === "staff" || !selectedStaff) {
    const svc = serviceList.find((s) => s.id === selectedService);
    return (
      <PageShell tenantName={tenant.name} steps={wizardSteps} activeIndex={1}>
        <StepHeader
          icon="pi-users"
          title="Elige un profesional"
          subtitle={svc?.name}
          backHref={`?step=service`}
        />

        <div className="p-4">
          {staffList.length === 0 && (
            <Message severity="info" text="No hay profesionales disponibles para este servicio." className="w-full" />
          )}

          <div className="flex flex-column gap-3">
            {staffList.map((st) => (
              <Link
                key={st.id}
                href={`?step=slot&service=${selectedService}&staff=${st.id}`}
                className="no-underline"
              >
                <div
                  className="border-round-xl p-4 cursor-pointer transition-all"
                  style={{
                    border: "1.5px solid var(--surface-border)",
                    background: "var(--surface-card)",
                  }}
                >
                  <div className="flex align-items-center gap-3">
                    {/* Avatar with initials */}
                    <span
                      className="flex align-items-center justify-content-center border-circle font-bold text-sm flex-shrink-0"
                      style={{
                        width: 44,
                        height: 44,
                        background: "color-mix(in srgb, var(--primary-color) 18%, transparent)",
                        color: "var(--primary-color)",
                        fontSize: "0.85rem",
                        letterSpacing: "0.05em",
                      }}
                    >
                      {initials(st.name)}
                    </span>

                    <div className="flex-1 min-w-0">
                      <p className="m-0 font-bold text-color break-words">{st.name}</p>
                      <p className="m-0 text-xs !text-color-secondary mt-0 break-words">{svc?.name}</p>
                    </div>

                    <span
                      className="flex align-items-center justify-content-center border-circle flex-shrink-0"
                      style={{
                        width: 28,
                        height: 28,
                        background: "var(--surface-ground)",
                        color: "var(--text-color-secondary)",
                      }}
                    >
                      <span className="pi pi-chevron-right" style={{ fontSize: "0.65rem" }} />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </PageShell>
    );
  }

  // ── Step 3: Slots ──────────────────────────────────────────────────────────
  const svc = serviceList.find((s) => s.id === selectedService);
  const stf = staffList.find((s) => s.id === selectedStaff);

  let slots: string[] = [];
  if (svc) {
    slots = await getAvailableSlots(
      tenant.id,
      selectedService,
      selectedStaff,
      selectedDate,
      svc.durationMinutes,
    );
  }

  return (
    <PageShell tenantName={tenant.name} steps={wizardSteps} activeIndex={2}>
      <StepHeader
        icon="pi-calendar"
        title="Elige un horario"
        subtitle={`${svc?.name ?? ""} · ${stf?.name ?? ""} · ${svc?.durationMinutes ?? 0} min`}
        backHref={`?step=staff&service=${selectedService}`}
      />

      <div className="p-4">
        {/* Date picker */}
        <div className="mb-4">
          <DatePicker
            slug={slug}
            locationSlug={locationSlug}
            serviceId={selectedService}
            staffId={selectedStaff}
            locationId={location.id}
            selectedDate={selectedDate}
          />
        </div>

        {/* Slots grid */}
        {slots.length === 0 ? (
          <div
            className="border-round-xl p-5 text-center"
            style={{ background: "var(--surface-ground)" }}
          >
            <span className="pi pi-calendar-times text-3xl !text-color-secondary mb-3 block" />
            <p className="text-sm !text-color-secondary m-0">No hay horarios disponibles este día</p>
          </div>
        ) : (
          <div className="grid!" style={{ gap: "0.5rem" }}>
            {slots.map((slot) => {
              const label = new Date(slot).toLocaleTimeString("es-CO", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "America/Bogota",
              });
              return (
                <div key={slot} className="col-4 md:col-3" style={{ padding: "0.25rem" }}>
                  <Link
                    href={`/book/${slug}/${locationSlug}/confirm?service=${selectedService}&staff=${selectedStaff}&slot=${encodeURIComponent(slot)}&locationId=${location.id}&tenantId=${tenant.id}`}
                    className="no-underline"
                  >
                    <button
                      className="w-full border-round-xl py-2 px-1 text-sm font-semibold cursor-pointer transition-all"
                      style={{
                        border: "1.5px solid var(--surface-border)",
                        background: "var(--surface-card)",
                        color: "var(--text-color)",
                      }}
                    >
                      {label}
                    </button>
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </PageShell>
  );
}
