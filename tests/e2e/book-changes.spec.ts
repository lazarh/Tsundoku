import { expect, test } from "@playwright/test";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("book change log records edits, covers and archive restore history", async ({
  page,
}) => {
  const stamp = Date.now();
  const email = `book-history-${stamp}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("History Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });

  await page.getByPlaceholder("Family name").fill(`History Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });

  await page.goto("/catalogue/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/^Title/).fill("History Book");
  await page.getByLabel("Author(s)").fill("History Author");
  await page.getByLabel("Condition", { exact: true }).selectOption("GOOD");
  await page.getByLabel("Cover", { exact: true }).setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: TINY_PNG,
  });
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page).not.toHaveURL(/\/catalogue\/new$/);
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);

  const log = page.locator("section", { hasText: "Change log" }).last();
  await expect(log.getByText("Created this book")).toBeVisible();
  await expect(log.getByText("History Reader")).toBeVisible();
  await expect(log.locator("time")).toHaveCount(1);

  // Edit fields and replace the cover.
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/edit$/);
  await page.getByLabel(/^Title/).fill("History Book Revised");
  await page.getByLabel("Publisher").fill("History Press");
  await page.getByLabel("Condition", { exact: true }).selectOption("MINT");
  await page.getByLabel("Cover", { exact: true }).setInputFiles({
    name: "cover2.png",
    mimeType: "image/png",
    buffer: TINY_PNG,
  });
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page).not.toHaveURL(/\/edit$/);
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);
  await expect(
    page.getByRole("heading", { name: "History Book Revised" }),
  ).toBeVisible();

  const logAfterEdit = page.locator("section", { hasText: "Change log" }).last();
  await expect(
    logAfterEdit.getByText("Changed Title: History Book → History Book Revised"),
  ).toBeVisible();
  await expect(
    logAfterEdit.getByText("Added Publisher: History Press"),
  ).toBeVisible();
  await expect(
    logAfterEdit.getByText("Changed Condition: Good → Mint"),
  ).toBeVisible();
  await expect(logAfterEdit.getByText("Cover changed")).toBeVisible();

  // Remove the cover.
  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Remove current cover").check();
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page).not.toHaveURL(/\/edit$/);
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);
  await expect(
    page.getByText("Cover removed", { exact: true }).last(),
  ).toBeVisible();

  // Archive and restore; earlier history survives.
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(page).toHaveURL(/\/catalogue$/);
  await page.goto("/archive");
  await page.getByRole("button", { name: "Restore" }).first().click();
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);
  await expect(
    page.getByRole("heading", { name: "History Book Revised" }),
  ).toBeVisible();

  const logAfterRestore = page
    .locator("section", { hasText: "Change log" })
    .last();
  await expect(logAfterRestore.getByText("Restored this book from archive")).toBeVisible();
  await expect(logAfterRestore.getByText("Created this book")).toBeVisible();
  await expect(logAfterRestore.getByText("Cover removed")).toBeVisible();
  await expect(
    logAfterRestore.getByText("Archived this book (Archived)"),
  ).toBeVisible();
});

test("book detail suggests multiple covers and applies the chosen one", async ({
  page,
}) => {
  const stamp = Date.now();
  const email = `cover-picker-${stamp}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Cover Chooser");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });

  await page.getByPlaceholder("Family name").fill(`Cover Picker Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });

  await page.goto("/catalogue/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/^Title/).fill("Cover Picker Book");
  await page.getByLabel("Author(s)").fill("Picker Author");
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page).not.toHaveURL(/\/catalogue\/new$/);
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);
  const bookId = page.url().split("/").pop()!;

  const candidates = [
    {
      coverUrl: "https://covers.example.test/candidate-1.jpg",
      title: "Cover Picker Book",
      authors: ["Picker Author"],
      isbn: "9780000000001",
      score: 0.95,
    },
    {
      coverUrl: "https://covers.example.test/candidate-2.jpg",
      title: "Cover Picker Book",
      authors: ["Picker Author"],
      isbn: "9780000000002",
      score: 0.8,
    },
  ];

  await page.route("**/covers.example.test/*.jpg", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: TINY_PNG }),
  );
  await page.route("**/api/covers/propose", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ candidates, currentCoverPath: null }),
    });
  });
  let applied: { bookId: string; coverUrl: string; locale: string } | null = null;
  await page.route("**/api/covers/apply", async (route) => {
    applied = route.request().postDataJSON() as {
      bookId: string;
      coverUrl: string;
      locale: string;
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, coverPath: "selected-cover.jpg" }),
    });
  });

  await page.getByRole("button", { name: "Suggest covers", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a cover" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("img", { name: "Suggested cover 1" })).toBeVisible();
  await expect(dialog.getByRole("img", { name: "Suggested cover 2" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Use this cover" })).toHaveCount(2);

  await dialog.getByRole("button", { name: "Use this cover" }).nth(1).click();
  await expect(dialog).toHaveCount(0);
  expect(applied).toEqual({
    bookId,
    coverUrl: candidates[1].coverUrl,
    locale: "en",
  });
});

test("cover picker explains a blocked source and keeps alternatives available", async ({
  page,
}) => {
  const stamp = Date.now();
  const email = `cover-blocked-${stamp}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Blocked Cover Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });

  await page.getByPlaceholder("Family name").fill(`Blocked Cover Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });

  await page.goto("/catalogue/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/^Title/).fill("Blocked Source Book");
  await page.getByLabel("Author(s)").fill("Blocked Author");
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page).not.toHaveURL(/\/catalogue\/new$/);
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);
  const bookId = page.url().split("/").pop()!;

  const candidates = [
    {
      coverUrl: "https://knigomania.bg/blocked-cover.jpg",
      title: "Blocked Source Book",
      authors: ["Blocked Author"],
      isbn: "9780000000001",
      score: 0.95,
    },
    {
      coverUrl: "https://cdn.example.test/accessible-cover.jpg",
      title: "Blocked Source Book",
      authors: ["Blocked Author"],
      isbn: "9780000000001",
      score: 0.9,
    },
  ];

  await page.route("**/cdn.example.test/*.jpg", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: TINY_PNG }),
  );
  await page.route("**/api/covers/propose", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ candidates, currentCoverPath: null }),
    });
  });
  let attempts = 0;
  let secondPayload: { coverUrl: string } | null = null;
  await page.route("**/api/covers/apply", async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await route.fulfill({
        status: 422,
        contentType: "application/json",
        body: JSON.stringify({
          error: "download_failed",
          reason: "http_error",
          status: 403,
          host: "knigomania.bg",
        }),
      });
      return;
    }
    secondPayload = route.request().postDataJSON() as { coverUrl: string };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, coverPath: "accessible.jpg" }),
    });
  });

  await page.getByRole("button", { name: "Suggest covers", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a cover" });
  await expect(dialog).toBeVisible();

  const useButtons = dialog.getByRole("button", { name: "Use this cover" });
  await useButtons.first().click();

  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText(
    "blocked the automatic download (HTTP 403 from knigomania.bg)",
  );
  await expect(alert).toContainText("upload it manually");
  await expect(useButtons).toHaveCount(2);
  await expect(dialog.getByRole("link", { name: "Open image" })).toHaveCount(2);
  await expect(
    dialog.getByRole("link", { name: "Upload manually" }),
  ).toHaveAttribute("href", `/catalogue/${bookId}/edit`);
  await expect(useButtons.first()).toBeEnabled();

  await useButtons.nth(1).click();
  await expect(dialog).toHaveCount(0);
  expect(secondPayload).toMatchObject({
    coverUrl: candidates[1].coverUrl,
  });
});
