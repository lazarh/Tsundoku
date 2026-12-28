import { expect, test } from "@playwright/test";

async function registerAndCreateFamily(page: import("@playwright/test").Page, prefix: string) {
  const stamp = Date.now();
  const email = `${prefix}-${stamp}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Market Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });

  await page.getByPlaceholder("Family name").fill(`${prefix} Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });
}

test("wishlist book can be promoted to the catalogue", async ({ page }) => {
  await registerAndCreateFamily(page, "wishlist");

  await page.getByRole("link", { name: "To Acquire", exact: true }).click();
  await expect(page).toHaveURL(/\/to-acquire$/);

  await page.getByPlaceholder("Wishlist name").fill("Wanted");
  await page.getByRole("button", { name: "Create wishlist" }).click();
  await expect(page.getByRole("link", { name: "Wanted" })).toBeVisible();

  await page.getByRole("link", { name: "Wanted" }).click();
  await page.getByRole("link", { name: "Add new book" }).click();
  await expect(page).toHaveURL(/\/to-acquire\/[a-z0-9]+\/new$/);

  await page.getByLabel(/^Title/).fill("Dune Messiah");
  await page.getByLabel("Author(s)").fill("Frank Herbert");
  await page.getByRole("button", { name: "Save book" }).click();

  await expect(page).toHaveURL(/\/to-acquire\/[a-z0-9]+$/);
  await expect(
    page.getByRole("link", { name: "Dune Messiah", exact: true }),
  ).toBeVisible();

  await page.getByText("Promote…").click();
  await page.getByRole("button", { name: "Promote to catalogue" }).click();

  await expect(page.getByText("This wishlist is empty.")).toBeVisible();

  await page.getByRole("link", { name: "Catalogue", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Dune Messiah", exact: true }),
  ).toBeVisible();
});

test("sell listing can be added from the catalogue and archived as sold", async ({
  page,
}) => {
  await registerAndCreateFamily(page, "sell");

  // The book must exist in the catalogue first.
  await page.getByRole("link", { name: "Catalogue", exact: true }).click();
  await page.getByRole("link", { name: "Add book" }).click();
  await expect(page).toHaveURL(/\/catalogue\/new$/);
  await page.getByLabel(/^Title/).fill("Used Dune");
  await page.getByLabel("Author(s)").fill("Frank Herbert");
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page.getByRole("heading", { name: "Used Dune" })).toBeVisible();

  // Two default sell/exchange groups are created on first visit.
  await page.getByRole("link", { name: "To Sell/Exchange", exact: true }).click();
  await expect(page).toHaveURL(/\/to-sell$/);
  await expect(page.getByRole("link", { name: /^To sell / })).toBeVisible();
  await expect(page.getByRole("link", { name: /^To exchange / })).toBeVisible();

  // Add the existing catalogue book to the "To sell" group via the fuzzy picker.
  await page.getByRole("link", { name: /^To sell / }).click();
  await expect(page).toHaveURL(/\/to-sell\/[a-z0-9]+$/);
  await page.getByLabel("Select a book").fill("used dun");
  await page.getByRole("option", { name: /Used Dune/ }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Used Dune", exact: true }),
  ).toBeVisible();

  // Archive it as sold from the group.
  await page.getByRole("link", { name: "To Sell/Exchange", exact: true }).click();
  await page.getByRole("link", { name: /^To sell / }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Archive", exact: true }).click();

  await expect(
    page.getByText("This group is empty. Add an existing book below."),
  ).toBeVisible();

  await page.getByRole("link", { name: "Archive", exact: true }).click();
  await expect(page).toHaveURL(/\/archive$/);
  const archivedRow = page.locator("li").filter({ hasText: "Used Dune" });
  await expect(archivedRow).toHaveCount(1);
  await expect(archivedRow).toContainText("Sold");
});
