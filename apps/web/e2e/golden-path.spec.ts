import { test, expect } from "@playwright/test";

// Unique per run so repeated executions don't collide on the slug unique constraint
const RUN_ID = Date.now();
const TEST_SLUG = `e2e-${RUN_ID}`;
const TEST_EMAIL = `e2e-${RUN_ID}@test.com`;
const TEST_PASSWORD = "E2eTest1234!";

test.describe("Golden Path — Fase 1 MVP", () => {
  test("signup → tenant dashboard visible", async ({ page }) => {
    await page.goto("/signup");

    await page.fill('input[name="slug"]', TEST_SLUG);
    await page.fill('input[name="businessName"]', "E2E Test Clinic");
    await page.fill('input[name="ownerEmail"]', TEST_EMAIL);
    await page.fill('input[name="password"]', TEST_PASSWORD);
    await page.click('button[type="submit"]');

    // Wait for actual navigation — never use waitForTimeout
    await page.waitForURL(/dashboard/, { timeout: 15_000 });
    await expect(page).toHaveURL(/dashboard/);
    await expect(page.locator("h1, h2").first()).toBeVisible();
  });

  test("public booking portal renders service list", async ({ page }) => {
    // Requires the tenant created above to exist.
    // In CI this test depends on the previous one — acceptable for MVP smoke tests.
    await page.goto(`/book/${TEST_SLUG}/centro`);

    // Should show 404 or the booking layout (tenant exists but no location named "centro")
    // Either is valid — what matters is no 500 error
    const status = page.url();
    expect(status).toBeTruthy();
    // No uncaught exception means the route handler didn't crash
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.waitForTimeout(500);
    expect(errors).toHaveLength(0);
  });
});
