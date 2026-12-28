import { expect, test } from "@playwright/test";

test("family owner can clean up all books after confirming", async ({
  page,
}) => {
  const stamp = Date.now();
  const email = `cleanup-${stamp}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Cleanup Owner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });

  await page.getByPlaceholder("Family name").fill(`Cleanup Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });

  await page.goto("/catalogue/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/^Title/).fill("Book To Delete");
  await page.getByLabel("Author(s)").fill("Cleanup Author");
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page).not.toHaveURL(/\/catalogue\/new$/, { timeout: 15_000 });
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);

  await page.goto("/profile");
  await expect(
    page.getByRole("heading", { name: "AI usage" }),
  ).toBeVisible();
  await expect(page.getByText("No queries yet.")).toBeVisible();
  const deleteButton = page.getByRole("button", { name: "Delete all books" });
  await expect(deleteButton).toBeEnabled();

  // Dismissing the confirmation keeps the book.
  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toContain("Delete all 1 books");
    await dialog.dismiss();
  });
  await deleteButton.click();

  await page.goto("/catalogue");
  await expect(page.getByRole("link", { name: "Book To Delete" })).toBeVisible();

  // Confirming deletes the books and shows the count.
  await page.goto("/profile");
  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toContain("Delete all 1 books");
    await dialog.accept();
  });
  await page.getByRole("button", { name: "Delete all books" }).click();
  await expect(page.getByText("Books deleted: 1.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete all books" }),
  ).toBeDisabled();

  await page.goto("/catalogue");
  await expect(
    page.getByRole("link", { name: "Book To Delete" }),
  ).toHaveCount(0);
});
