import { expect, test } from "@playwright/test";

test("scan page renders camera and manual search", async ({ page }) => {
  const stamp = Date.now();
  const email = `scan-${stamp}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Scan Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });

  await page.getByPlaceholder("Family name").fill(`Scan Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });

  await page.goto("/scan");
  await expect(
    page.getByRole("heading", { name: "Scan & add" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Start camera" }),
  ).toBeVisible();
  await expect(page.getByText("Manual search")).toBeVisible();

  // Camera is unavailable headlessly; manual search UI remains usable.
  await page.getByRole("combobox").first().selectOption("title");
  await page
    .getByPlaceholder("Book title")
    .fill("Dune");
  await expect(page.getByRole("button", { name: "Search" })).toBeEnabled();

  // Switching search type clears the field and stale results.
  await page.getByRole("combobox").first().selectOption("isbn");
  await expect(page.getByPlaceholder("ISBN")).toHaveValue("");
});

test("saving a scanned book stays on the scan page", async ({ page }) => {
  const stamp = Date.now();
  const email = `scan-save-${stamp}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Scan Saver");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });

  await page.getByPlaceholder("Family name").fill(`Scan Save Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });

  await page.goto("/scan");
  await page.getByRole("button", { name: "Enter manually" }).click();

  await page.getByLabel(/^Title/).fill("Scanned From Queue");
  await page.getByLabel(/^Author\(s\)/).fill("Queue Author");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page).toHaveURL(/\/scan$/, { timeout: 15_000 });
  await expect(
    page.getByText("Saved. Removed from the scan queue."),
  ).toBeVisible();
  await expect(page.getByText("Nothing scanned yet.")).toBeVisible();
});

test("saving one title-search result keeps the result list", async ({
  page,
}) => {
  const stamp = Date.now();
  const email = `scan-results-${stamp}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Results Reader");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });

  await page.getByPlaceholder("Family name").fill(`Results Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });

  await page.route("**/api/scan/lookup*", async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("q") === "spider") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          results: [
            {
              source: "serper",
              title: "Spider-Man One",
              authors: ["Writer One"],
              publisher: "Marvel",
              publicationYear: 2020,
              languageCode: "en",
              numPages: 120,
            },
            {
              source: "serper",
              title: "Spider-Man Two",
              authors: ["Writer Two"],
              publisher: "Marvel",
              publicationYear: 2021,
              languageCode: "en",
              numPages: 140,
            },
          ],
        }),
      });
    } else {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ results: [] }),
      });
    }
  });

  await page.goto("/scan");
  await page.getByRole("combobox").first().selectOption("title");
  await page.getByPlaceholder("Book title").fill("spider");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("Spider-Man One")).toBeVisible();
  await expect(page.getByText("Spider-Man Two")).toBeVisible();

  await page.getByRole("button", { name: "Use", exact: true }).first().click();
  await expect(page.getByLabel(/^Title/)).toHaveValue("Spider-Man One");
  await page.getByRole("button", { name: /^Save/ }).click();

  await expect(page).toHaveURL(/\/scan$/);
  await expect(
    page.getByText("Saved. Removed from the scan queue."),
  ).toBeVisible();
  await expect(page.getByText("Spider-Man Two")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Use", exact: true }),
  ).toHaveCount(2);
});

test("cover photo can be selected and previewed", async ({ page }) => {
  const stamp = Date.now();
  const email = `cover-scan-${stamp}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Cover Scanner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });

  await page.getByPlaceholder("Family name").fill(`Cover Scan Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });

  await page.goto("/scan");
  await page.getByRole("button", { name: "Scan cover" }).click();

  // 1×1 PNG, enough to exercise preview and submission wiring.
  await page.locator('input[type="file"]').setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });

  await expect(page.getByRole("img", { name: "Scan cover" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Search cover" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retake" })).toBeVisible();
});
