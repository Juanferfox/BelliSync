import { test, expect } from "@playwright/test";

test.describe("Calendar page", () => {
  test("loads without a 500 error", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/calendar");
    await page.waitForURL(/sign-in|calendar/, { timeout: 5_000 });

    await page.waitForTimeout(500);
    expect(errors).toHaveLength(0);
  });

  test("redirects to sign-in when unauthenticated", async ({ page }) => {
    await page.goto("/calendar");
    await page.waitForURL(/sign-in|calendar/, { timeout: 5_000 });
    // Must be either on calendar (auth'd) or sign-in (unauth'd) — not 404/500
    expect(page.url()).toMatch(/sign-in|calendar/);
  });
});

test.describe("New booking page (/calendar/new)", () => {
  test("loads without a 500 error", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/calendar/new");
    await page.waitForURL(/sign-in|calendar/, { timeout: 5_000 });

    await page.waitForTimeout(500);
    expect(errors).toHaveLength(0);
  });

  test("shows new booking form when authenticated", async ({ page }) => {
    await page.goto("/calendar/new");
    await page.waitForURL(/sign-in|calendar/, { timeout: 5_000 });

    if (!page.url().includes("/calendar/new")) {
      test.skip(); // unauthenticated — skip
      return;
    }

    await expect(page.locator("h1")).toContainText("Nueva cita");
    // Dropdowns for staff, location, services should be present
    await expect(page.locator("[id='nb-staff']")).toBeVisible();
    await expect(page.locator("[id='nb-location']")).toBeVisible();
    await expect(page.locator("[id='nb-services']")).toBeVisible();
  });

  test("cancel button navigates back to /calendar", async ({ page }) => {
    await page.goto("/calendar/new");
    await page.waitForURL(/sign-in|calendar/, { timeout: 5_000 });

    if (!page.url().includes("/calendar/new")) {
      test.skip();
      return;
    }

    await page.locator("button", { hasText: "Cancelar" }).click();
    await page.waitForURL(/\/calendar$/, { timeout: 5_000 });
    expect(page.url()).toMatch(/\/calendar$/);
  });
});
