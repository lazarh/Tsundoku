import { expect, test } from "@playwright/test";

test("statistics, CSV export, and JSON backup", async ({ page }) => {
  const stamp = Date.now();
  const email = `data-${stamp}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Data Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });

  await page.getByPlaceholder("Family name").fill(`Data Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });

  await page.getByRole("link", { name: "Catalogue", exact: true }).click();
  await page.getByRole("link", { name: "Add book" }).click();
  await page.getByLabel(/^Title/).fill("Dune");
  await page.getByLabel("Author(s)").fill("Frank Herbert");
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page.getByRole("heading", { name: "Dune" })).toBeVisible();

  await page.goto("/statistics");
  await expect(
    page.getByRole("heading", { name: "Statistics" }),
  ).toBeVisible();
  await expect(page.getByText("1 books")).toBeVisible();
  await expect(page.getByText("Frank Herbert")).toBeVisible();

  const csv = await page.request.get("/api/export");
  expect(csv.ok()).toBeTruthy();
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(await csv.text()).toContain("Dune");

  const backup = await page.request.get("/api/backup");
  expect(backup.ok()).toBeTruthy();
  const payload = (await backup.json()) as {
    version: number;
    books: { title: string }[];
  };
  expect(payload.version).toBe(1);
  expect(payload.books.some((book) => book.title === "Dune")).toBeTruthy();
});
