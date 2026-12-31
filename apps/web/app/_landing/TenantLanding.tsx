"use client";

import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { LandingPayload, Localized } from "@/lib/landing";
import { Icon } from "./icons";
import "./landing.css";

type Lang = "es" | "en";

/* ── i18n (port de src/i18n.ts) ─────────────────────────────────────────── */
const UI = {
  es: {
    products: "Lo más vendido", catalog: "Servicios", all: "Todos",
    mission: "Misión", vision: "Visión", contact: "Contáctanos",
    contactLead: "Escríbenos y reserva tu cita hoy mismo.",
    whatsappCta: "Escribir por WhatsApp", minutes: "min", poweredBy: "Hecho con",
    email: "Correo", address: "Dirección",
    menuServices: "Servicios", menuProducts: "Productos", menuContact: "Contacto",
  },
  en: {
    products: "Best sellers", catalog: "Services", all: "All",
    mission: "Mission", vision: "Vision", contact: "Contact us",
    contactLead: "Message us and book your appointment today.",
    whatsappCta: "Message on WhatsApp", minutes: "min", poweredBy: "Made with",
    email: "Email", address: "Address",
    menuServices: "Services", menuProducts: "Products", menuContact: "Contact",
  },
} as const;

function pick(value: Localized | null | undefined, lang: Lang): string {
  if (!value) return "";
  return (lang === "en" ? value.en || value.es : value.es || value.en) ?? "";
}

function waLink(number: string, message?: string | null): string {
  const base = `https://wa.me/${number.replace(/[^0-9]/g, "")}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}

function cssUrl(url: string): string {
  return url.replace(/["()\\]/g, "");
}

/* ── Branding → variables CSS (port de src/branding.ts) ──────────────────── */
function lightnessOf(hsl: string): number | null {
  const parts = hsl.trim().split(/\s+/);
  if (parts.length < 3) return null;
  const l = parseFloat(parts[2]!);
  return Number.isFinite(l) ? l : null;
}
function contrastOn(hsl: string): string {
  const l = lightnessOf(hsl);
  if (l === null) return "#ffffff";
  return l > 62 ? "#111111" : "#ffffff";
}
function cssFontStack(font: string): string {
  const safe = font.replace(/[^a-zA-Z0-9 ,'-]/g, "").trim();
  if (!safe) return "system-ui";
  return /\s/.test(safe) ? `'${safe}'` : safe;
}
function brandingVars(b: LandingPayload["branding"]): CSSProperties {
  const v: Record<string, string> = {
    "--primary": `hsl(${b.primaryHsl})`,
    "--accent": `hsl(${b.accentHsl || b.primaryHsl})`,
    "--on-primary": contrastOn(b.primaryHsl),
  };
  if (b.backgroundHsl) v["--bg"] = `hsl(${b.backgroundHsl})`;
  if (b.radiusRem) v["--radius"] = `${b.radiusRem}rem`;
  if (b.fontFamily) {
    v["--font"] = `${cssFontStack(b.fontFamily)}, system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  }
  return v as CSSProperties;
}

/* ── Componente principal ────────────────────────────────────────────────── */
export function TenantLanding({ data }: { data: LandingPayload }) {
  const [lang, setLang] = useState<Lang>("es");
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  // Preferencia de idioma del visitante (no en el render inicial → evita
  // mismatch de hidratación; el HTML SSR sale en español).
  useEffect(() => {
    const saved = localStorage.getItem("vs_landing_lang");
    if (saved === "es" || saved === "en") setLang(saved);
    else if (navigator.language?.toLowerCase().startsWith("en")) setLang("en");
  }, []);

  const changeLang = (next: Lang) => {
    setLang(next);
    try { localStorage.setItem("vs_landing_lang", next); } catch { /* no crítico */ }
    window.scrollTo({ top: 0 });
  };

  const tx = UI[lang];
  const { config, branding } = data;
  const hasCats = data.categories.length > 1;
  const catName = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c.name])),
    [data.categories],
  );
  const shownServices = activeCat
    ? data.services.filter((s) => s.categoryId === activeCat)
    : data.services;

  const heroTitle = pick(config.heroTitle, lang) || data.tenant.name;
  const heroSubtitle = pick(config.heroSubtitle, lang);
  const mission = pick(config.mission, lang);
  const vision = pick(config.vision, lang);
  const waCta = config.whatsappNumber
    ? waLink(config.whatsappNumber, pick(config.whatsappMessage, lang))
    : null;

  const socials = (
    [
      ["instagram", config.instagramUrl],
      ["facebook", config.facebookUrl],
      ["tiktok", config.tiktokUrl],
    ] as const
  ).filter(([, url]) => !!url);

  return (
    <div className="vslp" style={brandingVars(branding)} lang={lang}>
      {/* Header */}
      <header className="header">
        <div className="header__inner container">
          <a className="brand" href="#top" aria-label={data.tenant.name}>
            {branding.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="brand__logo" src={branding.logoUrl} alt={data.tenant.name} />
            ) : (
              <span className="brand__name">{data.tenant.name}</span>
            )}
          </a>
          <nav className="nav">
            {data.services.length > 0 && <a className="nav__link" href="#servicios">{tx.menuServices}</a>}
            {data.products.length > 0 && <a className="nav__link" href="#productos">{tx.menuProducts}</a>}
            <a className="nav__link" href="#contacto">{tx.menuContact}</a>
          </nav>
          <div className="lang" role="group" aria-label="Idioma / Language">
            <button type="button" className={`lang__btn${lang === "es" ? " is-active" : ""}`} aria-pressed={lang === "es"} onClick={() => changeLang("es")}>ES</button>
            <span className="lang__sep">/</span>
            <button type="button" className={`lang__btn${lang === "en" ? " is-active" : ""}`} aria-pressed={lang === "en"} onClick={() => changeLang("en")}>EN</button>
          </div>
        </div>
      </header>

      <main className="main">
        {/* Hero */}
        <section className={`hero${config.heroImageUrl ? " hero--image" : ""}`} id="top">
          {config.heroImageUrl && (
            <>
              <div className="hero__bg" style={{ backgroundImage: `url("${cssUrl(config.heroImageUrl)}")` }} />
              <div className="hero__scrim" />
            </>
          )}
          <div className="hero__content container">
            <h1 className="hero__title">{heroTitle}</h1>
            {heroSubtitle && <p className="hero__subtitle">{heroSubtitle}</p>}
            {waCta && (
              <a className="btn btn--primary hero__cta" href={waCta} target="_blank" rel="noopener">
                <Icon name="whatsapp" className="icon icon--sm" />{tx.whatsappCta}
              </a>
            )}
          </div>
        </section>

        {/* Productos */}
        {data.products.length > 0 && (
          <section className="section section--tint" id="productos">
            <div className="container">
              <h2 className="section__title">{tx.products}</h2>
              <div className="slider">
                <div className="slider__track">
                  {data.products.map((p) => (
                    <article className="pcard" key={p.id}>
                      <div className="pcard__media">
                        {p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img className="pcard__img" src={p.imageUrl} alt={p.name} loading="lazy" />
                        ) : (
                          <div className="pcard__placeholder" aria-hidden="true">{initials(p.name)}</div>
                        )}
                      </div>
                      <div className="pcard__body">
                        <h3 className="pcard__name">{p.name}</h3>
                        {p.description && <p className="pcard__desc">{p.description}</p>}
                        <span className="pcard__price">{p.priceLabel}</span>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Catálogo de servicios */}
        {data.services.length > 0 && (
          <section className="section" id="servicios">
            <div className="container">
              <h2 className="section__title">{tx.catalog}</h2>
              {hasCats && (
                <div className="chips" role="tablist">
                  <button type="button" className={`chip${activeCat === null ? " is-active" : ""}`} role="tab" aria-selected={activeCat === null} onClick={() => setActiveCat(null)}>{tx.all}</button>
                  {data.categories.map((c) => (
                    <button key={c.id} type="button" className={`chip${activeCat === c.id ? " is-active" : ""}`} role="tab" aria-selected={activeCat === c.id} onClick={() => setActiveCat(c.id)}>
                      {catName.get(c.id) || c.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="accordion">
                {shownServices.map((s) => {
                  const hasBody = !!(s.description && s.description.trim()) || !!s.durationMinutes || !!s.imageUrl;
                  const open = openId === s.id;
                  return (
                    <div className={`accordion__item${open ? " is-open" : ""}`} key={s.id}>
                      <button
                        type="button"
                        className="accordion__head"
                        aria-expanded={open}
                        disabled={!hasBody}
                        onClick={() => setOpenId(open ? null : s.id)}
                      >
                        <span className="accordion__name">{s.name}</span>
                        <span className="accordion__right">
                          <span className="accordion__price">{s.priceLabel}</span>
                          {hasBody && <Icon name="chevron" className="icon accordion__chevron" />}
                        </span>
                      </button>
                      <div className="accordion__panel" role="region" style={{ maxHeight: open ? 800 : 0 }}>
                        <div className="accordion__panelInner">
                          {s.imageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img className="accordion__img" src={s.imageUrl} alt={s.name} loading="lazy" />
                          )}
                          <div className="accordion__text">
                            {s.description && <p className="accordion__desc">{s.description}</p>}
                            {!!s.durationMinutes && (
                              <span className="accordion__meta">
                                <Icon name="clock" className="icon icon--xs" />{`${s.durationMinutes} ${tx.minutes}`}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Misión / Visión */}
        {(mission || vision) && (
          <section className="section section--tint" id="nosotros">
            <div className="container mv">
              {mission && (
                <article className="mv__card">
                  <h3 className="mv__label">{tx.mission}</h3>
                  <p className="mv__body">{mission}</p>
                </article>
              )}
              {vision && (
                <article className="mv__card">
                  <h3 className="mv__label">{tx.vision}</h3>
                  <p className="mv__body">{vision}</p>
                </article>
              )}
            </div>
          </section>
        )}

        {/* Contacto */}
        <section className="section contact" id="contacto">
          <div className="container contact__inner">
            <h2 className="section__title">{tx.contact}</h2>
            <p className="contact__lead">{tx.contactLead}</p>
            {waCta && (
              <a className="btn btn--primary btn--lg" href={waCta} target="_blank" rel="noopener">
                <Icon name="whatsapp" className="icon icon--sm" />{tx.whatsappCta}
              </a>
            )}
            {(config.address || config.contactEmail) && (
              <div className="contact__info">
                {config.address && (
                  <div className="info">
                    <Icon name="pin" className="icon info__icon" />
                    <div className="info__text">
                      <span className="info__label">{tx.address}</span>
                      <span className="info__value">{config.address}</span>
                    </div>
                  </div>
                )}
                {config.contactEmail && (
                  <div className="info">
                    <Icon name="mail" className="icon info__icon" />
                    <div className="info__text">
                      <span className="info__label">{tx.email}</span>
                      <a className="info__value info__value--link" href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>
                    </div>
                  </div>
                )}
              </div>
            )}
            {socials.length > 0 && (
              <div className="socials">
                {socials.map(([name, url]) => (
                  <a key={name} className="social" href={url!} target="_blank" rel="noopener" aria-label={name}>
                    <Icon name={name} className="icon" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="footer">
        <div className="container footer__inner">
          <span className="footer__name">{`© ${new Date().getFullYear()} ${data.tenant.name}`}</span>
          <a className="footer__powered" href="https://vitalsyncapp.cloud" target="_blank" rel="noopener">
            {tx.poweredBy} <strong>BelliSync</strong>
          </a>
        </div>
      </footer>
    </div>
  );
}
