import { expect, test, type Page } from "@playwright/test";

const ADMIN_EMAIL = "e2e-app-admin@example.com";
const ADMIN_PASSWORD = "password123";
const ADMIN_FAMILY = "E2E Admin Family";

async function signInOrRegisterAdmin(page: Page) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(ADMIN_EMAIL);
  await page.getByLabel("Password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();

  const arrived = page
    .waitForURL(/\/home$/, { timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  const failed = page
    .getByText("Invalid email or password.")
    .waitFor({ timeout: 10_000 })
    .then(() => null)
    .catch(() => "timeout" as const);

  const outcome = await Promise.race([arrived, failed]);

  if (outcome === true) return;

  if (outcome === "timeout" && /\/onboarding$/.test(page.url())) {
    // Existing admin account that does not have a family yet.
    await page.getByPlaceholder("Family name").fill(ADMIN_FAMILY);
    await page.getByRole("button", { name: "Create family" }).click();
    await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });
    return;
  }

  if (outcome !== null) {
    throw new Error(`Unexpected sign-in state at ${page.url()}`);
  }

  // First run: create the fixed app-admin account and its own family.
  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("E2E App Admin");
  await page.getByLabel("Email").fill(ADMIN_EMAIL);
  await page.getByLabel("Password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });
  await page.getByPlaceholder("Family name").fill(ADMIN_FAMILY);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });
}

test("app admin can switch to any family and non-admins cannot", async ({
  page,
}) => {
  const stamp = Date.now();
  const targetFamily = `Switch Target ${stamp}`;
  const targetBook = `Target Book ${stamp}`;

  // Another user creates a family containing a book.
  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Switch Target");
  await page
    .getByLabel("Email")
    .fill(`switch-target-${stamp}@example.com`);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });
  await page.getByPlaceholder("Family name").fill(targetFamily);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });

  // Non-admins do not see any family switcher.
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "Switch family" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Switch family" }),
  ).toHaveCount(0);

  await page.goto("/catalogue/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/^Title/).fill(targetBook);
  await page.getByLabel("Author(s)").fill("Target Author");
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/, { timeout: 15_000 });

  await page.context().clearCookies();
  await signInOrRegisterAdmin(page);

  // App admins get the sidebar menu and the Settings switcher.
  await expect(
    page.getByRole("button", { name: "Switch family" }),
  ).toBeVisible();
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "Switch family" }),
  ).toBeVisible();
  await expect(page.getByText(targetFamily)).toBeVisible();

  // Switch to another user's family (admin is not a member).
  await page
    .getByRole("button", { name: `Switch to ${targetFamily}` })
    .click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });
  await expect(page.getByText(targetFamily)).toBeVisible();

  await page.goto("/catalogue");
  await expect(
    page.getByRole("link", { name: targetBook }),
  ).toBeVisible();

  // Switch back to the admin's own family from the sidebar menu.
  await page.getByRole("button", { name: "Switch family" }).click();
  await page
    .getByRole("button", { name: `Switch to ${ADMIN_FAMILY}` })
    .click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });
  await expect(page.getByText(ADMIN_FAMILY)).toBeVisible();

  await page.goto("/catalogue");
  await expect(
    page.getByRole("link", { name: targetBook }),
  ).toHaveCount(0);
});
