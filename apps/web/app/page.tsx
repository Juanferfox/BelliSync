import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/lib/primereact";
import { getTenantContext } from "@/lib/tenant";
import { getLandingPayload } from "@/lib/landing";
import { TenantLanding } from "./_landing/TenantLanding";
import {
  CalendarDays,
  FileText,
  WalletCards,
  MessageCircle,
  Smartphone,
  Store,
  Building2,
  ShieldCheck,
  ChartNoAxesCombined,
  Bot,
  ArrowRight,
  Check,
} from "lucide-react";

const socialProof = [
  { label: "Prueba gratis", value: "7 días", note: "Sin tarjeta de crédito" },
  { label: "Todo en uno", value: "Agenda + POS", note: "CRM, inventario y contabilidad" },
  { label: "Recordatorios", value: "WhatsApp", note: "Confirmación automática de citas" },
  { label: "Pago mensual", value: "Mercado Pago", note: "Cancela cuando quieras" },
] as const;

const painPoints = [
  "Agenda manual y errores de disponibilidad",
  "WhatsApp saturado con mensajes repetitivos",
  "Clientes perdidos por no confirmar a tiempo",
  "Inventario sin control en tiempo real",
  "Reportes tardíos o inexistentes",
] as const;

const modules = [
  {
    icon: CalendarDays,
    title: "Agenda Inteligente",
    benefit: "Evita sobrecupos y coordina staff por sede.",
    result: "Más citas atendidas sin fricción operativa.",
  },
  {
    icon: FileText,
    title: "CRM Clínico",
    benefit: "Historial, consentimientos y seguimiento por cliente.",
    result: "Mayor fidelización y mejor trazabilidad.",
  },
  {
    icon: WalletCards,
    title: "POS e Inventario",
    benefit: "Venta, productos y stock en una sola vista.",
    result: "Menos pérdidas y mejor margen.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Contabilidad",
    benefit: "Cierre de caja, gastos y reportes por sede.",
    result: "Decisiones con datos y no con intuición.",
  },
  {
    icon: Building2,
    title: "Gestión de Staff",
    benefit: "Comisiones, disponibilidad y asignación inteligente.",
    result: "Equipo más productivo y medible.",
  },
  {
    icon: FileText,
    title: "Formularios y Consentimientos",
    benefit: "Recoge información clave antes de cada servicio.",
    result: "Procesos más seguros y estandarizados.",
  },
] as const;

const whatsappFlows = [
  "Confirmación de cita",
  "Recordatorio 24h",
  "Recordatorio 2h",
  "OTP de seguridad",
  "Reagendamiento asistido",
] as const;

const comparisonRows = [
  ["Agenda", "Sí", "Sí", "Sí"],
  ["CRM", "Sí", "Parcial", "Parcial"],
  ["POS", "Sí", "Parcial", "No"],
  ["WhatsApp integrado", "Sí", "Parcial", "Parcial"],
  ["PWA", "Sí", "No", "No"],
  ["White Label", "Sí", "No", "No"],
  ["Dominio propio", "Sí", "Parcial", "Parcial"],
  ["Multi-sede", "Sí", "Sí", "Parcial"],
  ["Contabilidad", "Sí", "Parcial", "No"],
] as const;

const industries = [
  "Clínicas estéticas",
  "Spas",
  "Barberías",
  "Centros de bienestar",
  "Fisioterapia",
  "Odontología",
  "Nutrición",
  "Psicología",
] as const;

const plans = [
  {
    name: "Starter",
    price: "$79.900",
    badge: "Para empezar",
    featured: false,
    features: [
      "1 sede",
      "Hasta 3 staff",
      "Agenda + CRM básico",
      "POS + inventario",
      "Soporte por email",
    ],
  },
  {
    name: "Plus",
    price: "$159.900",
    badge: "Más popular",
    featured: true,
    features: [
      "Hasta 3 sedes",
      "Hasta 15 staff",
      "Todo Starter",
      "WhatsApp de confirmación",
      "Contabilidad y comisiones",
      "Soporte email + chat",
    ],
  },
  {
    name: "Scale",
    price: "$299.900",
    badge: "Escala avanzada",
    featured: false,
    features: [
      "Sedes y staff ilimitado",
      "Todo Plus",
      "White Label",
      "Dominio propio",
      "PWA personalizada",
      "Soporte dedicado + WhatsApp",
    ],
  },
] as const;

const faq = [
  {
    q: "¿Cómo es la migración desde otro sistema?",
    a: "Te guiamos en el onboarding para trasladar servicios, staff y clientes con el menor impacto operativo posible.",
  },
  {
    q: "¿BelliSync se integra con WhatsApp?",
    a: "Sí. Puedes automatizar confirmaciones, recordatorios y flujos de comunicación clave.",
  },
  {
    q: "¿Qué opciones de pago soporta?",
    a: "La plataforma contempla integraciones para pagos online y flujos administrativos del negocio.",
  },
  {
    q: "¿Incluye White Label y dominio personalizado?",
    a: "Sí, en planes avanzados para marcas que buscan una experiencia 100% propia.",
  },
  {
    q: "¿Sirve para negocios multi-sede?",
    a: "Sí. Está diseñada para operar múltiples sedes, staff y recursos desde una sola operación central.",
  },
  {
    q: "¿Qué soporte reciben los equipos?",
    a: "Según el plan, incluye soporte por email, chat y canales dedicados para operaciones de mayor escala.",
  },
] as const;

/**
 * SEO: si el host es un tenant con landing publicada, el título/descr salen de
 * su negocio; si no, los metadatos por defecto de VitalSync (definidos en el
 * layout raíz, así que aquí no devolvemos nada en ese caso).
 */
export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getTenantContext();
  if (!tenant) return {};
  const payload = await getLandingPayload(tenant.tenantSlug);
  if (!payload) return {};
  const title = payload.branding.appName || payload.tenant.name;
  const description =
    payload.config.heroSubtitle?.es ||
    payload.config.mission?.es ||
    `Catálogo de servicios de ${payload.tenant.name}.`;
  return {
    title,
    description,
    openGraph: { title, description, images: payload.config.heroImageUrl ? [payload.config.heroImageUrl] : undefined },
    icons: payload.branding.faviconUrl ? { icon: payload.branding.faviconUrl } : undefined,
  };
}

export default async function HomePage() {
  // Si el host (subdominio o dominio propio) resuelve a un tenant con su landing
  // publicada (y plan elegible), renderizamos su catálogo público en el root.
  // Si no, cae a la home de marketing de VitalSync (el resto del componente).
  const tenant = await getTenantContext();
  if (tenant) {
    const payload = await getLandingPayload(tenant.tenantSlug);
    if (payload) return <TenantLanding data={payload} />;
  }

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };

  const orgSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "BelliSync",
    url: "https://vitalsyncapp.cloud",
    logo: "https://vitalsyncapp.cloud/brand/logo-color.webp",
  };

  const softwareSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "BelliSync",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, iOS, Android, Desktop",
    offers: {
      "@type": "Offer",
      priceCurrency: "COP",
      price: "79900",
    },
  };

  return (
    <div className="flex min-h-screen flex-column">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

      <nav
        className="sticky top-0 z-50 border-b backdrop-blur-xl"
        style={{
          backgroundColor: "color-mix(in srgb, var(--surface-section) 85%, transparent)",
          borderColor: "color-mix(in srgb, var(--surface-border) 60%, transparent)",
        }}
      >
        <div className="mx-auto flex max-w-7xl align-items-center justify-content-between gap-2 px-4 py-3 sm:px-6 lg:px-10">
          <Link href="/" className="flex align-items-center gap-2 no-underline">
            <Image src="/brand/logo-color.webp" alt="BelliSync" width={128} height={32} priority className="h-7 w-auto sm:h-8" />
            <span className="hidden text-xl font-extrabold sm:inline" style={{ color: "var(--landing-heading)" }}>BelliSync</span>
          </Link>

          <div className="hidden md:flex align-items-center gap-4">
            <a href="#modulos" className="no-underline text-sm font-semibold" style={{ color: "var(--landing-body)" }}>Módulos</a>
            <a href="#comparativa" className="no-underline text-sm font-semibold" style={{ color: "var(--landing-body)" }}>Comparativa</a>
            <a href="#planes" className="no-underline text-sm font-semibold" style={{ color: "var(--landing-body)" }}>Planes</a>
            <a href="#faq" className="no-underline text-sm font-semibold" style={{ color: "var(--landing-body)" }}>FAQ</a>
          </div>

          <div className="flex align-items-center gap-2">
            <Link href="/register" className="hidden sm:block">
              <Button
                label="Comenzar prueba gratuita"
                icon="pi pi-arrow-right"
                iconPos="right"
                className="landing-cta rounded-xl px-4 py-2 font-bold"
                style={{ backgroundImage: "var(--landing-icon-gradient)", boxShadow: "var(--landing-cta-shadow)" }}
              />
            </Link>
            <Link href="/sign-in">
              <Button label="Iniciar sesión" outlined className="rounded-xl px-3 py-2 text-sm font-bold sm:px-4 sm:text-base" />
            </Link>
          </div>
        </div>
      </nav>

      <section className="surface-100 relative overflow-hidden">
        <div className="absolute inset-0 bg-cover bg-center bg-no-repeat md:hidden" style={{ backgroundImage: "url('/brand/banner-mobile.webp')" }} />
        <div className="absolute inset-0 hidden bg-cover bg-center bg-no-repeat md:block" style={{ backgroundImage: "url('/brand/banner-desktop.webp')" }} />
        <div className="absolute inset-0" style={{ backgroundColor: "var(--landing-hero-overlay-mobile)" }} />

        <div className="relative z-10 mx-auto flex min-h-[70vh] w-full max-w-7xl items-start px-5 py-7 sm:px-6 md:min-h-[calc(100vh-76px)] md:items-center md:px-4 md:py-12 lg:px-10">
          <div className="max-w-3xl text-left">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full px-3 py-2 shadow-sm backdrop-blur-md" style={{ border: "1px solid var(--landing-badge-border)", backgroundColor: "color-mix(in srgb, var(--surface-section) 75%, transparent)" }}>
              <span className="text-sm font-extrabold" style={{ color: "var(--landing-heading)" }}>7 días gratis · Sin tarjeta · Activación rápida</span>
            </div>

            <h1 className="m-0 text-[2.2rem] font-extrabold leading-[0.98] tracking-tight sm:text-6xl lg:text-7xl" style={{ color: "var(--landing-heading)" }}>
              Gestiona todo tu negocio
              <br />
              desde una sola plataforma
            </h1>

            <p className="mt-5 max-w-2xl text-[1.05rem] leading-relaxed sm:text-xl" style={{ color: "var(--landing-body)" }}>
              Agenda online, CRM, POS, contabilidad, WhatsApp y automatización para clínicas, spas, centros estéticos y negocios de bienestar.
            </p>

            <div className="mt-8 flex flex-col items-start gap-3 sm:flex-row">
              <Link href="/register" className="w-full sm:w-auto">
                <Button
                  label="Comenzar prueba gratuita"
                  icon="pi pi-arrow-right"
                  iconPos="right"
                  size="large"
                  className="landing-cta w-full max-w-[360px] rounded-2xl px-6 py-3 text-base font-extrabold sm:w-auto"
                  style={{ backgroundImage: "var(--landing-icon-gradient)", boxShadow: "var(--landing-cta-shadow)" }}
                />
              </Link>
              <Link href="#planes" className="w-full sm:w-auto">
                <Button label="Ver planes" outlined size="large" className="w-full max-w-[360px] rounded-2xl px-6 py-3 text-base font-bold sm:w-auto" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-7 lg:px-10">
        <div className="grid! grid-cols-2! gap-3 md:grid-cols-4!">
          {socialProof.map((item) => (
            <article key={item.label} className="rounded-2xl px-4 py-4" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
              <p className="m-0 text-2xl font-extrabold" style={{ color: "var(--landing-heading)" }}>{item.value}</p>
              <p className="m-0 mt-1 text-sm font-semibold" style={{ color: "var(--landing-body)" }}>{item.label}</p>
              <p className="m-0 mt-1 text-xs" style={{ color: "var(--landing-body)" }}>{item.note}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-7 lg:px-10">
        <div className="grid! grid-cols-1! gap-5 lg:grid-cols-2!">
          <article className="rounded-[24px] p-6" style={{ border: "1px solid color-mix(in srgb, #ef4444 30%, var(--landing-card-border))", background: "color-mix(in srgb, #ef4444 5%, var(--surface-section))" }}>
            <h2 className="m-0 text-[1.8rem] font-extrabold" style={{ color: "var(--landing-heading)" }}>El caos operativo que frena tu crecimiento</h2>
            <ul className="mt-5 grid! gap-3 p-0">
              {painPoints.map((item) => (
                <li key={item} className="flex list-none items-start gap-2">
                  <span className="mt-1 size-2 rounded-full" style={{ background: "#ef4444" }} />
                  <span className="text-sm leading-6" style={{ color: "var(--landing-body)" }}>{item}</span>
                </li>
              ))}
            </ul>
          </article>

          <article className="rounded-[24px] p-6" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
            <h2 className="m-0 text-[1.8rem] font-extrabold" style={{ color: "var(--landing-heading)" }}>La solución: una operación centralizada</h2>
            <div className="mt-5 grid! grid-cols-2! gap-3">
              {["Agenda", "CRM", "POS", "Contabilidad", "WhatsApp", "Reservas Online"].map((item) => (
                <div key={item} className="rounded-xl px-3 py-3 text-sm font-bold text-center" style={{ backgroundColor: "color-mix(in srgb, var(--surface-section) 85%, transparent)", border: "1px solid var(--landing-card-border)", color: "var(--landing-heading)" }}>
                  {item}
                </div>
              ))}
            </div>
          </article>
        </div>
      </section>

      <section
        id="modulos"
        className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-7 lg:px-10"
        style={{ display: "none" }}
      >
        <div className="mx-auto mb-8 max-w-3xl text-center">
          <h2 className="m-0 text-[2rem] font-extrabold leading-tight md:text-[2.6rem]" style={{ color: "var(--landing-heading)" }}>Módulos principales para escalar con control</h2>
        </div>

        <div className="grid! grid-cols-1! gap-4 md:grid-cols-2! lg:grid-cols-3!">
          {modules.map((item) => {
            const Icon = item.icon;
            return (
              <article key={item.title} className="rounded-[24px] p-5" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)", boxShadow: "var(--landing-card-shadow)" }}>
                <div className="mb-4 grid! size-12 place-items-center rounded-xl" style={{ backgroundImage: "var(--landing-icon-gradient)" }}>
                  <Icon className="size-6 text-white" />
                </div>
                <h3 className="m-0 text-lg font-extrabold" style={{ color: "var(--landing-heading)" }}>{item.title}</h3>
                <p className="m-0 mt-3 text-sm leading-6" style={{ color: "var(--landing-body)" }}>{item.benefit}</p>
                <p className="m-0 mt-3 text-sm font-semibold" style={{ color: "hsl(var(--primary))" }}>Resultado: {item.result}</p>
                <div className="mt-4 rounded-xl p-3" style={{ border: "1px dashed var(--landing-card-border)", background: "color-mix(in srgb, var(--surface-section) 82%, transparent)" }}>
                  <p className="m-0 text-xs" style={{ color: "var(--landing-body)" }}>Screenshot/preview del módulo (placeholder).</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-7 lg:px-10">
        <div className="grid! grid-cols-1! gap-5 lg:grid-cols-2!">
          <article className="rounded-[24px] p-6" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
            <h2 className="m-0 text-[1.8rem] font-extrabold" style={{ color: "var(--landing-heading)" }}>WhatsApp automatizado que sí vende</h2>
            <p className="m-0 mt-3 text-sm leading-6" style={{ color: "var(--landing-body)" }}>
              Convierte conversaciones operativas en flujos automáticos de confirmación, asistencia y reagendamiento.
            </p>
            <ul className="mt-4 grid! gap-2 p-0">
              {whatsappFlows.map((item) => (
                <li key={item} className="flex list-none items-center gap-2 text-sm font-semibold" style={{ color: "var(--landing-heading)" }}>
                  <Check className="size-4" style={{ color: "hsl(var(--primary))" }} /> {item}
                </li>
              ))}
            </ul>
          </article>

          <article className="rounded-[24px] p-6" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
            <div className="grid! gap-3">
              <div className="max-w-[85%] rounded-2xl px-4 py-3 text-sm" style={{ backgroundColor: "color-mix(in srgb, var(--surface-section) 88%, transparent)", border: "1px solid var(--landing-card-border)" }}>
                Hola Laura, tu cita está confirmada para mañana a las 10:00 am.
              </div>
              <div className="ml-auto max-w-[85%] rounded-2xl px-4 py-3 text-sm text-white" style={{ backgroundImage: "var(--landing-icon-gradient)" }}>
                ¡Perfecto! Gracias 🙌
              </div>
              <div className="max-w-[85%] rounded-2xl px-4 py-3 text-sm" style={{ backgroundColor: "color-mix(in srgb, var(--surface-section) 88%, transparent)", border: "1px solid var(--landing-card-border)" }}>
                Te recordamos tu cita en 2 horas. ¿Deseas reprogramar?
              </div>
            </div>
          </article>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-7 lg:px-10">
        <div className="rounded-[24px] p-6" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
          <h2 className="m-0 text-[1.8rem] font-extrabold" style={{ color: "var(--landing-heading)" }}>Reservas online sin llamadas ni mensajes manuales</h2>
          <div className="mt-6 grid! grid-cols-1! gap-3 md:grid-cols-4!">
            {[
              "Cliente entra al portal",
              "Selecciona servicio y horario",
              "Confirma en segundos",
              "Asiste sin fricción",
            ].map((item, idx) => (
              <div key={item} className="rounded-xl p-4" style={{ border: "1px solid var(--landing-card-border)", backgroundColor: "color-mix(in srgb, var(--surface-section) 85%, transparent)" }}>
                <p className="m-0 text-xs font-bold" style={{ color: "hsl(var(--primary))" }}>Paso {idx + 1}</p>
                <p className="m-0 mt-2 text-sm font-semibold" style={{ color: "var(--landing-heading)" }}>{item}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-7 lg:px-10">
        <div className="grid! grid-cols-1! gap-5 lg:grid-cols-3!">
          <article className="rounded-[24px] p-5" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
            <Smartphone className="size-6" style={{ color: "hsl(var(--primary))" }} />
            <h3 className="m-0 mt-4 text-lg font-extrabold" style={{ color: "var(--landing-heading)" }}>Instálala como aplicación</h3>
            <p className="m-0 mt-2 text-sm leading-6" style={{ color: "var(--landing-body)" }}>Android, iPhone y escritorio, sin App Store ni Play Store.</p>
          </article>
          <article className="rounded-[24px] p-5" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
            <Store className="size-6" style={{ color: "hsl(var(--primary))" }} />
            <h3 className="m-0 mt-4 text-lg font-extrabold" style={{ color: "var(--landing-heading)" }}>Tu marca. Tu dominio. Tu aplicación.</h3>
            <p className="m-0 mt-2 text-sm leading-6" style={{ color: "var(--landing-body)" }}>BelliSync → Glow Studio | agenda.glowstudio.com</p>
          </article>
          <article className="rounded-[24px] p-5" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
            <Building2 className="size-6" style={{ color: "hsl(var(--primary))" }} />
            <h3 className="m-0 mt-4 text-lg font-extrabold" style={{ color: "var(--landing-heading)" }}>Multi-sede centralizada</h3>
            <p className="m-0 mt-2 text-sm leading-6" style={{ color: "var(--landing-body)" }}>Medellín, Bogotá, Cali y Barranquilla en una sola operación.</p>
          </article>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-7 lg:px-10">
        <div className="rounded-[24px] p-6" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
          <h2 className="m-0 text-[1.8rem] font-extrabold" style={{ color: "var(--landing-heading)" }}>Seguridad y tecnología de nivel empresarial</h2>
          <div className="mt-5 grid! grid-cols-1! gap-3 md:grid-cols-2! lg:grid-cols-5!">
            {["PostgreSQL", "Backups automáticos", "Infraestructura cloud", "Roles y permisos", "Protección de datos"].map((item) => (
              <div key={item} className="rounded-xl px-3 py-3 text-sm font-semibold text-center" style={{ border: "1px solid var(--landing-card-border)", color: "var(--landing-heading)" }}>
                <ShieldCheck className="mx-auto mb-2 size-4" style={{ color: "hsl(var(--primary))" }} />
                {item}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="comparativa" className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-7 lg:px-10">
        <div className="overflow-x-auto rounded-[24px]" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr>
                {["Característica", "BelliSync", "AgendaPro", "Fresha"].map((head) => (
                  <th key={head} className="px-4 py-4 text-left text-sm font-extrabold" style={{ borderBottom: "1px solid var(--landing-card-border)", color: "var(--landing-heading)" }}>
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comparisonRows.map((row) => (
                <tr key={row[0]}>
                  <td className="px-4 py-3 text-sm font-semibold" style={{ borderBottom: "1px solid var(--landing-card-border)", color: "var(--landing-heading)" }}>{row[0]}</td>
                  {row.slice(1).map((cell, idx) => (
                    <td key={`${row[0]}-${idx}`} className="px-4 py-3 text-sm" style={{ borderBottom: "1px solid var(--landing-card-border)", color: idx === 0 ? "hsl(var(--primary))" : "var(--landing-body)", fontWeight: idx === 0 ? 700 : 500 }}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-7 lg:px-10">
        <div className="rounded-[24px] p-6" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
          <h2 className="m-0 text-[1.8rem] font-extrabold" style={{ color: "var(--landing-heading)" }}>Industrias donde BelliSync acelera el crecimiento</h2>
          <div className="mt-5 grid! grid-cols-2! gap-3 md:grid-cols-4!">
            {industries.map((item) => (
              <div key={item} className="rounded-xl px-3 py-3 text-sm font-semibold text-center" style={{ border: "1px solid var(--landing-card-border)", color: "var(--landing-heading)" }}>
                {item}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="planes" className="mx-auto w-full max-w-7xl px-4 py-7 md:px-6 md:py-8 lg:px-10">
        <div className="mx-auto mb-8 max-w-3xl text-center">
          <h2 className="m-0 text-[2rem] font-extrabold leading-tight md:text-[2.7rem]" style={{ color: "var(--landing-heading)" }}>
            Planes para cada etapa del negocio
          </h2>
        </div>

        <div className="grid! grid-cols-1! gap-5 lg:grid-cols-3!" style={{ gridAutoRows: "1fr" }}>
          {plans.map((plan) => (
            <article key={plan.name} className="relative flex min-h-full flex-col rounded-[28px] p-5" style={{ border: "1px solid var(--landing-card-border)", background: plan.featured ? "linear-gradient(145deg, color-mix(in srgb, hsl(var(--primary)) 8%, var(--surface-section)), var(--surface-section))" : "var(--landing-card-bg)", boxShadow: plan.featured ? "0 24px 70px color-mix(in srgb, hsl(var(--primary)) 18%, transparent)" : "var(--landing-card-shadow)" }}>
              <span className="inline-flex rounded-full px-3 py-1 text-xs font-bold" style={{ backgroundColor: "color-mix(in srgb, var(--surface-section) 80%, transparent)", color: "var(--landing-body)", border: "1px solid var(--landing-card-border)" }}>{plan.badge}</span>
              <h3 className="m-0 mt-5 text-2xl font-extrabold" style={{ color: "var(--landing-heading)" }}>{plan.name}</h3>
              <div className="mt-6 flex items-end gap-1">
                <span className="text-4xl font-extrabold" style={{ color: "var(--landing-heading)" }}>{plan.price}</span>
                <span className="pb-1 text-sm font-semibold" style={{ color: "var(--landing-body)" }}>COP/mes</span>
              </div>
              <ul className="mt-6 grid! gap-3 p-0">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex list-none items-start gap-3">
                    <span className="mt-0.5 grid! size-5 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ backgroundImage: "var(--landing-icon-gradient)" }}>
                      ✓
                    </span>
                    <span className="text-sm leading-6" style={{ color: "var(--landing-body)" }}>{feature}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-6">
                <Link href="/register" className="no-underline">
                  <Button label={plan.featured ? "Comenzar ahora" : "Elegir plan"} className="landing-cta w-full rounded-2xl py-3 font-extrabold" style={{ backgroundImage: "var(--landing-icon-gradient)", boxShadow: "var(--landing-cta-shadow)" }} />
                </Link>
              </div>
            </article>
          ))}
        </div>

        <p className="m-0 mt-5 text-center text-sm" style={{ color: "var(--landing-body)" }}>
          ¿Necesitas condiciones corporativas? Tenemos modalidad Enterprise bajo evaluación comercial.
        </p>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-7 lg:px-10">
        <div className="rounded-[24px] p-6" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
          <div className="flex items-center gap-2">
            <Bot className="size-5" style={{ color: "hsl(var(--primary))" }} />
            <h2 className="m-0 text-[1.6rem] font-extrabold" style={{ color: "var(--landing-heading)" }}>El futuro de la gestión ya está en camino</h2>
          </div>
          <p className="m-0 mt-3 text-sm leading-6" style={{ color: "var(--landing-body)" }}>
            NORA AI (roadmap): capacidades de automatización asistida para operaciones de mayor velocidad y precisión.
          </p>
          <div className="mt-5 grid! grid-cols-1! gap-3 md:grid-cols-2! lg:grid-cols-4!">
            {["Agendar citas", "Responder WhatsApp", "Analizar métricas", "Automatizar tareas"].map((item) => (
              <div key={item} className="rounded-xl px-3 py-3 text-sm font-semibold text-center" style={{ border: "1px dashed var(--landing-card-border)", color: "var(--landing-heading)" }}>
                {item}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="mx-auto w-full max-w-7xl px-4 py-7 md:px-6 md:py-8 lg:px-10">
        <div className="mx-auto mb-8 max-w-3xl text-center">
          <h2 className="m-0 text-[2rem] font-extrabold leading-tight md:text-[2.6rem]" style={{ color: "var(--landing-heading)" }}>Preguntas frecuentes</h2>
        </div>
        <div className="grid! grid-cols-1! gap-4 md:grid-cols-2!">
          {faq.map((item) => (
            <details key={item.q} className="rounded-[18px] p-4" style={{ border: "1px solid var(--landing-card-border)", background: "var(--landing-card-bg)" }}>
              <summary className="cursor-pointer text-sm font-extrabold" style={{ color: "var(--landing-heading)" }}>{item.q}</summary>
              <p className="mb-0 mt-3 text-sm leading-6" style={{ color: "var(--landing-body)" }}>{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 pb-5 md:px-6 lg:px-10">
        <div className="rounded-[28px] px-6 py-6 text-center md:px-10 md:py-8" style={{ backgroundImage: "var(--landing-icon-gradient)", boxShadow: "var(--landing-cta-shadow)" }}>
          <h2 className="m-0 text-[1.9rem] font-extrabold text-white md:text-[2.4rem]">Deja de usar cinco herramientas diferentes</h2>
          <p className="mx-auto mt-3 mb-0 max-w-2xl text-sm leading-7 text-white md:text-base">
            Gestiona tu negocio desde una sola plataforma y escala con control operativo real.
          </p>
          <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/register" className="w-full sm:w-auto">
              <Button label="Comenzar prueba gratuita" className="w-full rounded-2xl px-6 py-3 font-extrabold sm:w-auto" />
            </Link>
            <Link href="/sign-in" className="w-full sm:w-auto">
              <Button label="Iniciar sesión" outlined className="w-full rounded-2xl border-white px-6 py-3 font-bold text-white sm:w-auto" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="vs-footer mt-4">
        <div className="vs-footer-left">
          <Image src="/brand/logo-color.webp" alt="BelliSync" width={52} height={52} className="vs-footer-logo" />
          <div>
            <h4>BelliSync</h4>
            <p>La plataforma todo en uno para salud, belleza y bienestar.</p>
          </div>
        </div>

        <div className="vs-footer-links">
          <a href="#modulos">Módulos</a>
          <a href="#comparativa">Comparativa</a>
          <a href="#planes">Planes</a>
          <a href="#faq">FAQ</a>
        </div>

        <div className="vs-footer-copy">© 2026 BelliSync — Una solución de Neuratik</div>
      </footer>
    </div>
  );
}
