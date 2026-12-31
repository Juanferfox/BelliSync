import { redirect } from "next/navigation";
import Link from "next/link";
import { requireMembership } from "@/lib/require-membership";
import { getTenantContext } from "@/lib/tenant";
import { enforceSubscriptionGate, getTenantSubscription } from "@/lib/subscription";
import { hasFeature, normalizePlan, PLAN_FEATURES, type Feature } from "@/lib/entitlements";
import { PlanFeaturesProvider } from "@/components/plan-features-provider";
import { CurrencyProvider } from "@/components/currency-provider";
import { getTenantCurrency } from "@/lib/money";
import { getTenantBranding } from "@/lib/theme";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import LogoutButton from "@/components/auth/logout-button";
import { TenantMobileNav } from "@/components/navigation/tenant-mobile-nav";
import { TopNav } from "@/components/navigation/top-nav";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { db, users, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";

export default async function TenantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getTenantContext();
  if (!ctx) {
    redirect("/sign-in");
  }

  // Sin sesión → a login (no a /no-access). Importante para el PWA que abre en
  // /dashboard: si no hay sesión debe mostrar el inicio de sesión.
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    redirect("/sign-in");
  }

  // Cambio de contraseña obligatorio en el primer login.
  const user = await db.query.users.findFirst({
    where: eq(users.id, session.user.id),
    columns: { mustChangePassword: true },
  });
  if (user?.mustChangePassword) {
    redirect("/change-password");
  }

  const member = await requireMembership();
  if (!member) {
    redirect("/no-access");
  }

  // Gate de suscripción en la carga inicial. La navegación client-side la cubre
  // (tenant)/template.tsx, que sí se re-ejecuta en cada cambio de ruta.
  await enforceSubscriptionGate(ctx.tenantId);

  const [branding, locale, sub, tenantRow] = await Promise.all([
    getTenantBranding(ctx.tenantId),
    getLocale(),
    getTenantSubscription(ctx.tenantId),
    db.query.tenants.findFirst({ where: eq(tenants.id, ctx.tenantId), columns: { settings: true } }),
  ]);
  const t = getT(locale);
  const plan = sub?.plan;
  const currency = getTenantCurrency(tenantRow?.settings as Record<string, unknown> | null);

  const cssVars = [
    branding.primaryHsl ? `--primary: ${branding.primaryHsl};` : "",
    branding.secondaryHsl ? `--secondary: ${branding.secondaryHsl};` : "",
    branding.accentHsl ? `--accent: ${branding.accentHsl};` : "",
    branding.backgroundHsl ? `--background: ${branding.backgroundHsl};` : "",
    branding.fontFamily ? `--font-sans: ${branding.fontFamily};` : "",
    branding.radiusRem ? `--radius: ${branding.radiusRem}rem;` : "",
  ]
    .filter(Boolean)
    .join("");

  // Basic CSS sanitization: strip constructs that could exfiltrate data or break layout.
  const safeCss = branding.customCss
    ? branding.customCss
        .replace(/<\/style>/gi, "")
        .replace(/@import\b/gi, "/* @import blocked */")
        .replace(/javascript:/gi, "/* js: blocked */")
    : null;

  // Navegación agrupada por categorías (acordeón) para reducir el scroll.
  // `feature` opcional: el item sólo se muestra si el plan lo incluye.
  type NavItem = { href: string; label: string; feature?: Feature };
  const allNavGroups: { key: string; label: string; items: NavItem[] }[] = [
    {
      key: "inicio",
      label: t("nav.group.inicio"),
      items: [
        { href: "/dashboard", label: t("nav.dashboard") },
      ],
    },
    {
      key: "operacion",
      label: t("nav.group.operacion"),
      items: [
        { href: "/calendar",     label: t("nav.calendar") },
        { href: "/calendar/new", label: t("nav.schedule") },
        { href: "/clients",      label: t("nav.clients") },
        { href: "/packages",     label: t("nav.packages") },
      ],
    },
    {
      key: "ventas",
      label: t("nav.group.ventas"),
      items: [
        { href: "/pos",            label: t("nav.pos") },
        { href: "/pos/products",   label: t("nav.products") },
        { href: "/pos/comisiones", label: t("nav.commissions"), feature: "commissions" },
        { href: "/pos/cierre",     label: t("nav.cash-close"),  feature: "cash_close" },
      ],
    },
    {
      key: "finanzas",
      label: t("nav.group.finanzas"),
      items: [
        { href: "/accounting/dashboard",  label: t("nav.accounting"),  feature: "accounting" },
        { href: "/accounting/expenses",   label: t("nav.expenses"),    feature: "accounting" },
        { href: "/accounting/suppliers",  label: t("nav.suppliers"),   feature: "accounting" },
        { href: "/accounting/categories", label: t("nav.categories"),  feature: "accounting" },
      ],
    },
    {
      key: "reportes",
      label: t("nav.reports"),
      items: [
        { href: "/reports",          label: t("reports.summary") },
        { href: "/reports/bookings", label: t("reports.bookings") },
        { href: "/reports/sales",    label: t("reports.sales") },
        { href: "/reports/cash",     label: t("reports.cash") },
        { href: "/reports/expenses", label: t("reports.expenses"), feature: "accounting" },
        { href: "/reports/clients",  label: t("reports.clients") },
        { href: "/reports/supplies", label: t("reports.supplies") },
      ],
    },
    {
      key: "settings",
      label: t("nav.group.settings"),
      items: [
        { href: "/settings/business",  label: "Negocio" },
        { href: "/settings/locations", label: t("nav.locations") },
        { href: "/settings/staff",     label: t("nav.staff") },
        { href: "/settings/services",  label: t("nav.services") },
        { href: "/settings/supplies",  label: t("nav.supplies") },
        { href: "/settings/resources", label: t("nav.resources"), feature: "resources" },
        { href: "/settings/forms",     label: t("nav.forms"),     feature: "forms" },
        { href: "/settings/whatsapp",  label: t("nav.whatsapp"),  feature: "whatsapp" },
        { href: "/settings/landing",   label: "Landing / Catálogo", feature: "landing" },
        { href: "/settings/branding",  label: t("nav.branding"),  feature: "branding" },
        { href: "/settings/domain",    label: t("nav.domain"),    feature: "custom_domain" },
        { href: "/settings/payments",  label: t("nav.payments") },
        { href: "/settings/billing",   label: t("nav.billing") },
        { href: "/settings/audit",     label: t("nav.audit"),     feature: "audit_trail" },
        { href: "/settings/password",  label: t("nav.password") },
      ],
    },
  ];

  // Filtra por plan: oculta items gateados que el plan no incluye y grupos vacíos.
  const navGroups = allNavGroups
    .map((g) => ({
      ...g,
      items: g.items.filter((it) => !it.feature || hasFeature(plan, it.feature)),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="flex min-h-screen flex-col bg-[hsl(var(--background))]">
      <style>{`:root{${cssVars}}`}</style>
      {safeCss && <style>{safeCss}</style>}

      {/* ── Barra superior única (estilo AgendaPro): libera todo el ancho ── */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-card/85 backdrop-blur-xl">
        <div className="flex items-center gap-4 px-4 py-2.5 md:px-6">
          {/* Marca */}
          <Link
            href="/dashboard"
            className="flex min-w-0 shrink-0 items-center gap-2 no-underline"
          >
            {branding.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={branding.logoUrl}
                alt={branding.appName ?? ctx.tenantSlug}
                className="h-8 w-auto max-w-[140px] shrink-0 object-contain"
              />
            ) : null}
            <span className="hidden max-w-[180px] truncate text-base font-extrabold text-foreground sm:block">
              {branding.appName ?? ctx.tenantSlug}
            </span>
          </Link>

          {/* Navegación desktop */}
          <div className="hidden min-w-0 flex-1 lg:block">
            <TopNav groups={navGroups} />
          </div>

          {/* Lado derecho desktop */}
          <div className="ml-auto hidden shrink-0 items-center gap-2.5 lg:flex">
            <span className="max-w-[160px] truncate rounded-full bg-muted/60 px-3 py-1 text-xs font-semibold text-foreground">
              {ctx.tenantSlug}
            </span>
            <ThemeToggle />
            <LocaleSwitcher current={locale} />
            <LogoutButton iconOnly />
          </div>

          {/* Menú móvil */}
          <div className="ml-auto flex items-center gap-1.5 lg:hidden">
            <ThemeToggle />
            <TenantMobileNav
              appName={branding.appName ?? ctx.tenantSlug}
              tenantSlug={ctx.tenantSlug}
              groups={navGroups}
              locale={locale}
            />
          </div>
        </div>
      </header>

      <main className="min-w-0 flex-1 overflow-x-hidden bg-muted/20">
        <PlanFeaturesProvider features={[...PLAN_FEATURES[normalizePlan(plan)]]}>
          <CurrencyProvider currency={currency}>{children}</CurrencyProvider>
        </PlanFeaturesProvider>
      </main>

      {/* Footer global (igual para todos los tenants, no white-label) */}
      <footer className="border-t border-border/70 bg-card/60">
        <div className="flex flex-col items-center justify-between gap-2 px-4 py-3 text-xs text-muted-foreground sm:flex-row md:px-6">
          <span>
            © {new Date().getFullYear()} BelliSync · {t("footer.property")}
          </span>
          <Link
            href="/legal/terms"
            className="text-muted-foreground no-underline hover:text-foreground hover:underline"
          >
            {t("footer.terms")}
          </Link>
        </div>
      </footer>
    </div>
  );
}
