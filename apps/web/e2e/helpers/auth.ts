import { expect, type Page } from "@playwright/test";

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `[marketing-screenshots] Falta variable de entorno obligatoria: ${name}`,
    );
  }
  return value;
}

export function getAuthEnv() {
  return {
    email: requiredEnv("VITALSYNC_E2E_EMAIL"),
    password: requiredEnv("VITALSYNC_E2E_PASSWORD"),
  };
}

export async function loginWithEnv(page: Page) {
  const { email, password } = getAuthEnv();

  await page.goto("/sign-in", { waitUntil: "domcontentloaded" });

  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);

  const submitButton = page.locator('button[type="submit"]').first();
  await expect(submitButton).toBeVisible({ timeout: 15_000 });
  await submitButton.click();

  await page.waitForLoadState("domcontentloaded");
  await page.waitForURL((url) => !url.pathname.includes("/sign-in"), {
    timeout: 25_000,
  });

  await expect(page).not.toHaveURL(/\/sign-in/);
}
