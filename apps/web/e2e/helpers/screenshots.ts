import { mkdir } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

export const MARKETING_SCREENSHOTS_DIR = path.resolve(
  process.cwd(),
  "public/marketing/screenshots",
);

export type CaptureResult = {
  name: string;
  outputPath: string;
  ok: boolean;
  reason?: string;
};

export async function ensureMarketingDirs() {
  await mkdir(path.join(MARKETING_SCREENSHOTS_DIR, "desktop"), { recursive: true });
  await mkdir(path.join(MARKETING_SCREENSHOTS_DIR, "mobile"), { recursive: true });
}

export async function waitForUiStable(page: Page) {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(250);
  try {
    await page.waitForLoadState("networkidle", { timeout: 5_000 });
  } catch {
    // No bloqueamos el flujo si la página mantiene polling o sockets.
  }

  const blockers = page.locator(
    '.p-skeleton, [aria-busy="true"], [data-loading="true"], .loading, .loader, .spinner',
  );
  const count = await blockers.count();
  if (count > 0) {
    await expect(blockers.first()).toBeHidden({ timeout: 6_000 }).catch(() => {
      // Si persiste, seguimos y documentamos por screenshot igualmente.
    });
  }
}

export async function normalizePageBeforeShot(page: Page) {
  await page.evaluate(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });

    const selectorsToHide = [
      '[role="dialog"]',
      ".p-dialog-mask",
      ".p-sidebar-mask",
      ".p-overlaypanel",
      ".p-dropdown-panel",
      ".p-datepicker",
      ".p-toast",
      ".cookie-banner",
      "#cookie-banner",
      ".intercom-lightweight-app",
    ];

    selectorsToHide.forEach((selector) => {
      document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
        el.style.display = "none";
      });
    });

    document
      .querySelectorAll<HTMLInputElement>('input[type="email"], input[type="tel"], input[type="password"]')
      .forEach((el) => {
        el.value = "********";
      });

    const styleId = "marketing-shot-mask-style";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.innerHTML = `
        [data-sensitive="true"],
        .sensitive,
        [data-testid*="email"],
        [data-testid*="phone"] {
          filter: blur(8px) !important;
        }
      `;
      document.head.appendChild(style);
    }
  });

  await page.waitForTimeout(120);
}

export async function captureNamedScreenshot(
  page: Page,
  kind: "desktop" | "mobile",
  fileName: string,
  fullPage = true,
): Promise<CaptureResult> {
  const outputPath = path.join(MARKETING_SCREENSHOTS_DIR, kind, fileName);

  try {
    await waitForUiStable(page);
    await normalizePageBeforeShot(page);

    await page.screenshot({
      path: outputPath,
      fullPage,
      animations: "disabled",
    });

    return { name: fileName, outputPath, ok: true };
  } catch (error) {
    return {
      name: fileName,
      outputPath,
      ok: false,
      reason: error instanceof Error ? error.message : "Error desconocido",
    };
  }
}
