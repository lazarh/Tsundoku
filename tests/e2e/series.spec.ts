import { expect, test } from "@playwright/test";

test("create a series, fill a slot, and adjust positions", async ({ page }) => {
  const stamp = Date.now();
  const email = `series-${stamp}@example.com`;

  // Register, create a family, and add a book.
  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Series Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.getByPlaceholder("Family name").fill(`Series Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/);

  await page.getByRole("link", { name: "Catalogue", exact: true }).click();
  await page.getByRole("link", { name: "Add book" }).click();
  await page.getByLabel(/^Title/).fill("Foundation");
  await page.getByLabel("Author(s)").fill("Isaac Asimov");
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page.getByRole("heading", { name: "Foundation" })).toBeVisible();

  // Create a series with two positions.
  await page.getByRole("link", { name: "Series", exact: true }).click();
  await expect(page).toHaveURL(/\/series$/);
  await page.getByPlaceholder("Series name").fill("Foundation Series");
  await page.getByLabel("Number of positions").fill("2");
  await page.getByRole("button", { name: "Create series" }).click();

  await expect(page).toHaveURL(/\/series\/[a-z0-9]+$/);
  await expect(page.getByText("0 / 2 owned")).toBeVisible();
  await expect(page.getByTestId("series-slot")).toHaveCount(2);
  await expect(
    page.locator('[data-testid="series-slot"][data-filled="false"]'),
  ).toHaveCount(2);

  // Fill the first slot using the fuzzy book picker.
  await page.getByLabel("Select a book").first().fill("Foundaton");
  await page.getByRole("option", { name: /Foundation/ }).click();
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await expect(page.getByText("1 / 2 owned")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Foundation", exact: true }),
  ).toBeVisible();

  // Increase the position count.
  await page.getByLabel("Number of positions").fill("3");
  await page.getByRole("button", { name: "Update" }).click();
  await expect(page.getByText("1 / 3 owned")).toBeVisible();
  await expect(page.getByTestId("series-slot")).toHaveCount(3);
  await expect(
    page.locator('[data-testid="series-slot"][data-filled="false"]'),
  ).toHaveCount(2);

  // Remove the book from its slot.
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("0 / 3 owned")).toBeVisible();
});
