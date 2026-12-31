// Captura screenshots de marketing (2x) del tenant de vitrina `aura-spa`.
// SOLO contra la app local con BD aislada (launch config `web-local`, puerto 3002).
//
// Uso:
//   psql -h localhost -U juanvasquez -d vitalsync_local -f scripts/seed-demo-marketing.sql
//   DEMO_EMAIL=... DEMO_PASSWORD=... node scripts/capture-marketing-screenshots.mjs
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

// playwright vive en apps/web/node_modules
const { chromium } = createRequire(path.resolve("node_modules/.pnpm/playwright@1.59.1/node_modules/playwright/package.json"))("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:3002";
const SLUG = process.env.DEMO_SLUG ?? "aura-spa";
const OUT = path.resolve("marketing/social/screenshots");
const { DEMO_EMAIL, DEMO_PASSWORD } = process.env;
if (!DEMO_EMAIL || !DEMO_PASSWORD) throw new Error("Define DEMO_EMAIL y DEMO_PASSWORD");
if (!/localhost|127\.0\.0\.1/.test(BASE)) throw new Error("Solo contra local");

// Día con agenda llena (la semilla densifica ayer → +5 días).
const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString("en-CA", { timeZone: "America/Bogota" });

const desktopPages = [
  ["01-dashboard", "/dashboard"],
  ["02-agenda", `/calendar?view=day&date=${tomorrow}`],
  ["02b-agenda-semana", `/calendar?view=week&date=${tomorrow}`],
  ["03-pos", "/pos"],
  ["04-clientes", "/clients"],
  ["05-reportes", "/reports"],
  ["06-reservas-reporte", "/reports/bookings"],
  ["07-caja", "/reports/cash"],
  ["08-whatsapp", "/settings/whatsapp"],
  ["09-ficha-cliente", `/clients/${process.env.DEMO_CLIENT_ID ?? ""}`],
];
const mobilePages = [
  ["m01-reserva-publica", `/book/${SLUG}`],
  ["m02-agenda", `/calendar?view=day&date=${tomorrow}`],
  ["m03-dashboard", "/dashboard"],
];

async function session(browser, viewport, isMobile) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile, hasTouch: isMobile, locale: "es-CO", timezoneId: "America/Bogota", colorScheme: "dark" });
  const res = await ctx.request.post(`${BASE}/api/auth/sign-in/email`, {
    data: { email: DEMO_EMAIL, password: DEMO_PASSWORD },
    headers: { origin: BASE },
  });
  if (!res.ok()) throw new Error(`login ${res.status()}`);
  await ctx.addCookies([{ name: "dev-tenant-slug", value: SLUG, url: BASE }]);
  return ctx;
}

async function shoot(ctx, list, suffix) {
  const page = await ctx.newPage();
  for (const [name, route] of list) {
    await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
    await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }); // oculta el badge de dev
    await page.waitForTimeout(800);
    await page.evaluate((host) => {
      // Agenda: subir la grilla a la mañana (por defecto salta a la hora actual).
      const label = [...document.querySelectorAll("*")].find((el) => el.childElementCount === 0 && /^0?9:00$/.test(el.textContent?.trim() ?? ""));
      let box = label?.parentElement;
      while (box && !(box.scrollHeight > box.clientHeight + 20 && getComputedStyle(box).overflowY !== "visible")) box = box.parentElement;
      if (label && box) box.scrollTop = Math.max(0, label.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 8);
      window.scrollTo(0, 0);
      // Mostrar el dominio de producción en vez del host local/túnel.
      const re = /(https?:\/\/)?([a-z0-9-]+\.trycloudflare\.com|localhost:\d+)/g;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) if (re.test(n.nodeValue ?? "")) n.nodeValue = n.nodeValue.replace(re, "vitalsyncapp.cloud");
      for (const i of document.querySelectorAll("input")) if (re.test(i.value)) i.value = i.value.replace(re, "vitalsyncapp.cloud");
    });
    await page.waitForTimeout(300);
    const file = path.join(OUT, `${name}${suffix}.png`);
    await page.screenshot({ path: file });
    console.log("✓", file, page.url().replace(BASE, ""));
  }
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  await shoot(await session(browser, { width: 1440, height: 900 }, false), desktopPages, "");
  await shoot(await session(browser, { width: 390, height: 844 }, true), mobilePages, "");
} finally {
  await browser.close();
}
