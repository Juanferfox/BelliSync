import path from "node:path";
import { test, expect, chromium, devices, type BrowserContext, type Page } from "@playwright/test";
import { ensureMarketingDirs, captureNamedScreenshot, type CaptureResult } from "./helpers/screenshots";
import { loginWithEnv } from "./helpers/auth";

type ShotTarget = {
  name: string;
  file: string;
  path: string;
  requiresAuth?: boolean;
};

const baseUrl = (process.env.VITALSYNC_E2E_BASE_URL ?? "http://localhost:3000").trim();
const tenantSlug = (process.env.VITALSYNC_E2E_TENANT_SLUG ?? "").trim();
const locationSlug = (process.env.VITALSYNC_E2E_LOCATION_SLUG ?? "").trim();

const desktopPublicTargets = (): ShotTarget[] => {
  const publicTargets: ShotTarget[] = [
    { name: "Landing", file: "01-landing.png", path: "/" },
  ];

  if (tenantSlug && locationSlug) {
    publicTargets.push({
      name: "Portal de reservas",
      file: "02-booking-portal.png",
      path: `/book/${tenantSlug}/${locationSlug}`,
    });
  }

  return publicTargets;
};

const desktopPrivateTargets: ShotTarget[] = [
  { name: "Dashboard", file: "03-dashboard.png", path: "/dashboard", requiresAuth: true },
  { name: "Calendar", file: "04-calendar.png", path: "/calendar", requiresAuth: true },
  { name: "Clients", file: "05-clients.png", path: "/clients", requiresAuth: true },
  { name: "POS", file: "06-pos.png", path: "/pos", requiresAuth: true },
  { name: "POS Products", file: "07-inventory.png", path: "/pos/products", requiresAuth: true },
  { name: "POS Cierre", file: "08-pos-cierre.png", path: "/pos/cierre", requiresAuth: true },
  { name: "Accounting", file: "09-accounting.png", path: "/accounting/dashboard", requiresAuth: true },
  { name: "Accounting Expenses", file: "10-accounting-expenses.png", path: "/accounting/expenses", requiresAuth: true },
  { name: "Staff", file: "11-staff.png", path: "/settings/staff", requiresAuth: true },
  { name: "Services", file: "12-services.png", path: "/settings/services", requiresAuth: true },
  { name: "Locations", file: "13-locations.png", path: "/settings/locations", requiresAuth: true },
  { name: "WhatsApp", file: "14-whatsapp.png", path: "/settings/whatsapp", requiresAuth: true },
  { name: "Domain", file: "15-white-label-domain.png", path: "/settings/domain", requiresAuth: true },
  { name: "Billing", file: "16-billing.png", path: "/settings/billing", requiresAuth: true },
];

const mobileTargets: ShotTarget[] = [
  { name: "Landing mobile", file: "01-landing.png", path: "/" },
  ...(tenantSlug && locationSlug
    ? [{ name: "Booking portal mobile", file: "02-booking-portal.png", path: `/book/${tenantSlug}/${locationSlug}` }]
    : []),
  { name: "Dashboard mobile", file: "03-dashboard.png", path: "/dashboard", requiresAuth: true },
  { name: "Calendar mobile", file: "04-calendar.png", path: "/calendar", requiresAuth: true },
  { name: "Clients mobile", file: "05-clients.png", path: "/clients", requiresAuth: true },
];

async function openAndCapture(
  page: Page,
  target: ShotTarget,
  mode: "desktop" | "mobile",
  authenticatedOrigin?: string,
): Promise<CaptureResult> {
  try {
    const targetUrl = authenticatedOrigin && target.requiresAuth
      ? new URL(target.path, authenticatedOrigin).toString()
      : target.path;

    await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });

    if (target.requiresAuth && page.url().includes("/sign-in")) {
      return {
        name: target.file,
        outputPath: path.join(process.cwd(), "public/marketing/screenshots", mode, target.file),
        ok: false,
        reason: `Ruta ${target.path} redireccionó a /sign-in`,
      };
    }

    return await captureNamedScreenshot(page, mode, target.file, true);
  } catch (error) {
    return {
      name: target.file,
      outputPath: path.join(process.cwd(), "public/marketing/screenshots", mode, target.file),
      ok: false,
      reason: error instanceof Error ? error.message : "Error desconocido",
    };
  }
}

test.describe("Marketing Screenshots", () => {
  test("captura flujo público + privado desktop/mobile", async ({ page, context }) => {
    test.setTimeout(8 * 60_000);
    await ensureMarketingDirs();

    const desktopResults: CaptureResult[] = [];
    const mobileResults: CaptureResult[] = [];
    const failures: CaptureResult[] = [];

    console.log("[marketing-screenshots] Iniciando captura desktop pública...");

    for (const target of desktopPublicTargets()) {
      if (!tenantSlug || !locationSlug) {
        if (target.path.startsWith("/book/")) {
          console.log(`[marketing-screenshots] SKIP ${target.name}: faltan VITALSYNC_E2E_TENANT_SLUG y/o VITALSYNC_E2E_LOCATION_SLUG`);
          continue;
        }
      }

      const result = await openAndCapture(page, target, "desktop");
      desktopResults.push(result);
      if (!result.ok) {
        failures.push(result);
        console.log(`[marketing-screenshots] FAIL ${target.name}: ${result.reason}`);
      } else {
        console.log(`[marketing-screenshots] OK ${target.name}`);
      }
    }

    // Intento no destructivo de flujo de booking (service/staff/time) sin confirmar.
    if (tenantSlug && locationSlug) {
      try {
        await page.goto(`/book/${tenantSlug}/${locationSlug}`, { waitUntil: "domcontentloaded" });
        const serviceCard = page.locator('a[href*="step=staff"]').first();
        if (await serviceCard.count()) {
          await serviceCard.click();
          await page.waitForLoadState("domcontentloaded");
          desktopResults.push(await captureNamedScreenshot(page, "desktop", "02a-booking-service-selection.png", true));
        }

        const staffCard = page.locator('a[href*="step=slot"]').first();
        if (await staffCard.count()) {
          await staffCard.click();
          await page.waitForLoadState("domcontentloaded");
          desktopResults.push(await captureNamedScreenshot(page, "desktop", "02b-booking-staff-selection.png", true));
        }

        desktopResults.push(await captureNamedScreenshot(page, "desktop", "02c-booking-time-selection.png", true));
      } catch (error) {
        console.log(`[marketing-screenshots] SKIP booking flow avanzado: ${error instanceof Error ? error.message : "error"}`);
      }
    }

    console.log("[marketing-screenshots] Iniciando login para rutas privadas...");
    await loginWithEnv(page);
    const authenticatedOrigin = new URL(page.url()).origin;

    // Reutiliza sesión autenticada para mobile.
    const storageState = await context.storageState();

    for (const target of desktopPrivateTargets) {
      const result = await openAndCapture(page, target, "desktop", authenticatedOrigin);
      desktopResults.push(result);
      if (!result.ok) {
        failures.push(result);
        console.log(`[marketing-screenshots] FAIL ${target.name}: ${result.reason}`);
      } else {
        console.log(`[marketing-screenshots] OK ${target.name}`);
      }
    }

    console.log("[marketing-screenshots] Iniciando captura mobile...");
    const mobileBrowser = await chromium.launch({ headless: true, channel: "chrome" });
    const mobileContext: BrowserContext = await mobileBrowser.newContext({
      ...devices["iPhone 14"],
      baseURL: baseUrl,
      storageState,
      viewport: { width: 390, height: 844 },
    });

    const mobilePage = await mobileContext.newPage();
    const mobileAuthenticatedOrigin = authenticatedOrigin;

    for (const target of mobileTargets) {
      if (target.path.startsWith("/book/") && (!tenantSlug || !locationSlug)) {
        console.log(`[marketing-screenshots] SKIP ${target.name}: faltan slugs de booking`);
        continue;
      }

      const result = await openAndCapture(
        mobilePage,
        target,
        "mobile",
        mobileAuthenticatedOrigin,
      );
      mobileResults.push(result);
      if (!result.ok) {
        failures.push(result);
        console.log(`[marketing-screenshots] FAIL ${target.name}: ${result.reason}`);
      } else {
        console.log(`[marketing-screenshots] OK ${target.name}`);
      }
    }

    await mobilePage.close();
    await mobileContext.close();
    await mobileBrowser.close();

    console.log("\nScreenshots generados:");
    console.log(`- desktop: ${desktopResults.filter((r) => r.ok).length}`);
    console.log(`- mobile: ${mobileResults.filter((r) => r.ok).length}`);
    console.log(`- fallidos: ${failures.length}`);

    if (failures.length) {
      console.log("\nRutas fallidas:");
      for (const fail of failures) {
        console.log(`- ${fail.name}: ${fail.reason}`);
      }
    }

    expect(desktopResults.some((r) => r.ok)).toBeTruthy();
  });
});
