import { expect, test } from "@playwright/test";

test("create and edit a book through the UI", async ({ page }) => {
  const stamp = Date.now();
  const email = `catalogue-${stamp}@example.com`;

  // Register and create a family.
  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Test Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.getByPlaceholder("Family name").fill(`Test Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/);

  // Add a book through the manual form.
  await page.getByRole("link", { name: "Catalogue", exact: true }).click();
  await expect(page).toHaveURL(/\/catalogue$/);
  await page.getByRole("link", { name: "Add book" }).click();
  await expect(page).toHaveURL(/\/catalogue\/new$/);

  await page.getByLabel(/^Title/).fill("Hyperion");
  await page.getByLabel(/^Subtitle/).fill("A Novel");
  await page.getByLabel("Author(s)").fill("Dan Simmons");
  await page.getByLabel(/^Place of publication/).fill("New York");
  await page.getByLabel(/^Dimensions/).fill("21 cm");
  await page.getByLabel(/^Genre/).fill("Science fiction");
  await page.getByLabel(/^Notes/).fill("Book one");
  await page.getByLabel(/^List price/).fill("16.00");
  await page.getByRole("button", { name: "Save book" }).click();

  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);
  await expect(page.getByRole("heading", { name: "Hyperion" })).toBeVisible();
  await expect(page.getByText("A Novel")).toBeVisible();
  await expect(page.getByText("New York")).toBeVisible();
  await expect(page.getByText("21 cm")).toBeVisible();
  await expect(page.getByText("Science fiction")).toBeVisible();
  await expect(page.getByText("Book one")).toBeVisible();
  await expect(page.getByText("16.00", { exact: true })).toBeVisible();

  // Edit the title; the extra catalogue fields stay intact.
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/edit$/);
  await page.getByLabel(/^Title/).fill("Hyperion (Revised)");
  await page.getByRole("button", { name: "Save book" }).click();

  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);
  await expect(
    page.getByRole("heading", { name: "Hyperion (Revised)" }),
  ).toBeVisible();
  await expect(page.getByText("A Novel")).toBeVisible();
  await expect(page.getByText("16.00", { exact: true })).toBeVisible();

  // It appears in the catalogue list.
  await page.getByRole("link", { name: "Catalogue", exact: true }).click();
  await expect(page.getByRole("link", { name: "Hyperion (Revised)" })).toBeVisible();
});

test("recent additions show uploaded covers", async ({ page }) => {
  const stamp = Date.now();
  const email = `recent-cover-${stamp}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Cover Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.getByPlaceholder("Family name").fill(`Cover Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/);

  await page.goto("/catalogue/new");
  await page.getByLabel(/^Title/).fill("Covered Book");
  await page.getByLabel("Author(s)").fill("Cover Author");

  // 1×1 PNG, enough to exercise upload and serving.
  await page.getByLabel("Cover").setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page).not.toHaveURL(/\/catalogue\/new$/);
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);

  await page.goto("/home");
  const cover = page.locator('img[src^="/api/images/"]').first();
  await expect(cover).toBeVisible();
  await expect
    .poll(() =>
      cover.evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);

  // The recent addition row opens the book.
  const recentLink = page.getByRole("link", { name: /Covered Book/ });
  await recentLink.click();
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);
  await expect(page.getByRole("heading", { name: "Covered Book" })).toBeVisible();
});

test("catalogue defaults to tiles and remembers list view", async ({ page }) => {
  const stamp = Date.now();
  const email = `catalogue-view-${stamp}@example.com`;
  const title = `Tile View Book ${stamp}`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("View Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.getByPlaceholder("Family name").fill(`View Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/);

  await page.goto("/catalogue/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/^Title/).fill(title);
  await page.getByLabel("Author(s)").fill("Tile Author");
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page).not.toHaveURL(/\/catalogue\/new$/);
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  // Tiles are the default for a new user.
  const listToggle = page.getByRole("button", { name: "List view", exact: true });
  const tilesToggle = page.getByRole("button", { name: "Tile view", exact: true });
  await page.goto("/catalogue");
  await expect(tilesToggle).toHaveAttribute("aria-pressed", "true");
  await expect(listToggle).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();

  // Switching to list saves the preference and shows row layout.
  await listToggle.click();
  await expect(page).toHaveURL(/view=list/);
  await expect(listToggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();

  // The list choice survives navigation and filtering/reset.
  await page.goto("/catalogue");
  await expect(listToggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();

  await page
    .getByPlaceholder("Title, author, publisher, ISBN/ISSN, shelf…")
    .fill("Tile View");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/view=list/);
  await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Reset", exact: true }).click();
  await expect(page).toHaveURL(/view=list/);
  await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();

  // Switching back to tiles is remembered as well.
  await tilesToggle.click();
  await expect(page).toHaveURL(/view=tiles/);
  await expect(tilesToggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link", { name: title, exact: true })).toHaveCount(0);

  await page.goto("/catalogue");
  await expect(tilesToggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();
  await expect(page.getByRole("link", { name: title, exact: true })).toHaveCount(0);
});
