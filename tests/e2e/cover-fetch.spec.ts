import { expect, test } from "@playwright/test";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("fetch covers selects missing covers, allows inclusion, and reviews candidates", async ({
  page,
}) => {
  const stamp = Date.now();
  const email = `cover-fetch-${stamp}@example.com`;
  const missingTitle = `Missing Cover ${stamp}`;
  const coveredTitle = `Covered Book ${stamp}`;

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Cover Fetcher");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });

  await page.getByPlaceholder("Family name").fill(`Cover Fetch Family ${stamp}`);
  await page.getByRole("button", { name: "Create family" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });

  // Book without a cover.
  await page.goto("/catalogue/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/^Title/).fill(missingTitle);
  await page.getByLabel("Author(s)").fill("Missing Author");
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);

  // Book with an uploaded cover.
  await page.goto("/catalogue/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/^Title/).fill(coveredTitle);
  await page.getByLabel("Author(s)").fill("Covered Author");
  await page.getByLabel("Cover").setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: TINY_PNG,
  });
  await page.getByRole("button", { name: "Save book" }).click();
  await expect(page).toHaveURL(/\/catalogue\/[a-z0-9]+$/);

  // Sidebar entry opens the missing-cover selection mode.
  await page.getByRole("link", { name: "Fetch covers", exact: true }).click();
  await expect(page).toHaveURL(/\/catalogue\?/);
  await expect(page).toHaveURL(/cover=missing/);
  await expect(page).toHaveURL(/view=tiles/);
  await expect(page).toHaveURL(/select=1/);
  await expect(page.locator('select[name="cover"]')).toHaveValue("missing");
  await expect(page.getByText("1 selected")).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(missingTitle) })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(coveredTitle) })).toHaveCount(0);

  // Deselect the missing-cover book.
  const missingCheckbox = page.getByRole("checkbox", {
    name: `Select ${missingTitle}`,
  });
  await expect(missingCheckbox).toBeChecked();
  await missingCheckbox.click();
  await expect(page.getByText("0 selected")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Fetch covers", exact: true }),
  ).toBeDisabled();

  // Show all books and include both the covered and the missing-cover book.
  await page.locator('select[name="cover"]').selectOption("");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByRole("link", { name: new RegExp(coveredTitle) })).toBeVisible();
  await expect(missingCheckbox).not.toBeChecked();

  const coveredCheckbox = page.getByRole("checkbox", {
    name: `Select ${coveredTitle}`,
  });
  await expect(coveredCheckbox).not.toBeChecked();
  await coveredCheckbox.click();
  await expect(page.getByText("1 selected")).toBeVisible();
  await missingCheckbox.click();
  await expect(page.getByText("2 selected")).toBeVisible();

  const bookIds: string[] = [];
  for (const title of [coveredTitle, missingTitle]) {
    const href = await page
      .getByRole("link", { name: new RegExp(title) })
      .getAttribute("href");
    const id = href?.split("/").pop();
    expect(id).toBeTruthy();
    bookIds.push(id!);
  }

  const fetchedBookIds: string[] = [];
  const candidateUrl = "https://covers.example.test/candidate.jpg";
  await page.route("**/covers.example.test/candidate.jpg", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: TINY_PNG }),
  );
  await page.route("**/api/covers/fetch", async (route) => {
    const payload = route.request().postDataJSON() as { bookIds: string[] };
    fetchedBookIds.push(...payload.bookIds);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        results: payload.bookIds.map((id, index) =>
          index === 0
            ? { id, status: "updated", coverPath: "stub-cover.jpg" }
            : {
                id,
                status: "needs-review",
                title: missingTitle,
                authors: ["Missing Author"],
                candidates: [
                  {
                    coverUrl: candidateUrl,
                    title: missingTitle,
                    authors: ["Missing Author"],
                    score: 0.5,
                  },
                ],
              },
        ),
      }),
    });
  });

  const applied: { bookId: string; coverUrl: string }[] = [];
  await page.route("**/api/covers/apply", async (route) => {
    const payload = route.request().postDataJSON() as {
      bookId: string;
      coverUrl: string;
    };
    applied.push(payload);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, coverPath: "chosen-cover.jpg" }),
    });
  });

  await page.getByRole("button", { name: "Fetch covers", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Fetch covers for 2 books?" }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Fetch covers", exact: true })
    .click();

  await expect(page.getByText("1 updated")).toBeVisible();
  await expect(page.getByText("1 to review")).toBeVisible();
  expect(fetchedBookIds.sort()).toEqual([...bookIds].sort());

  // Review the uncertain candidate and apply it.
  await page.getByRole("button", { name: "Review covers (1)" }).click();
  const reviewDrawer = page.getByRole("dialog", {
    name: "Review cover candidates",
  });
  await expect(
    reviewDrawer.getByRole("heading", { name: missingTitle }),
  ).toBeVisible();
  await reviewDrawer.getByRole("button", { name: "Use this cover" }).click();

  await expect
    .poll(() => applied.length)
    .toBe(1);
  expect(applied[0]).toEqual({
    bookId: bookIds[1],
    coverUrl: candidateUrl,
  });
  await expect(reviewDrawer).toHaveCount(0);
  await expect(page.getByText("2 updated")).toBeVisible();
});
