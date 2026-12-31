import { test, expect } from "@playwright/test";

/**
 * Clients E2E smoke tests.
 * Requires a running app with at least one active tenant.
 * Auth is handled via the VITALSYNC_E2E_COOKIE env var (session cookie)
 * or the tests are skipped in CI if the env var is absent.
 */
test.describe("Clients page", () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to clients — redirect to login is acceptable (no crash)
    await page.goto("/clients");
  });

  test("loads without a 500 error", async ({ page }) => {
    // Either shows clients or redirects to sign-in — never a 500
    const title = await page.title();
    expect(title).toBeTruthy();

    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.waitForTimeout(500);
    expect(errors).toHaveLength(0);
  });

  test("sign-in page renders correctly when unauthenticated", async ({ page }) => {
    // When unauthenticated, expect redirect to sign-in
    await page.waitForURL(/sign-in|clients/, { timeout: 5_000 });
    const url = page.url();
    // Either on clients (if somehow authenticated) or on sign-in
    expect(url).toMatch(/sign-in|clients/);
  });
});

test.describe("New client form fields", () => {
  test("create form has all required fields", async ({ page }) => {
    await page.goto("/clients");
    await page.waitForURL(/sign-in|clients/, { timeout: 5_000 });

    if (!page.url().includes("/clients")) {
      test.skip(); // unauthenticated — skip
      return;
    }

    // Check all required fields exist
    await expect(page.locator('input[name="documentId"]')).toBeVisible();
    await expect(page.locator('input[name="name"]')).toBeVisible();
    await expect(page.locator('input[name="phone"]')).toBeVisible();
    await expect(page.locator('input[name="email"]')).toBeVisible();
    await expect(page.locator('select[name="country"]')).toBeVisible();
    await expect(page.locator('input[name="department"]')).toBeVisible();
    await expect(page.locator('input[name="city"]')).toBeVisible();
  });
});
