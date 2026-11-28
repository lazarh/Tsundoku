import { expect, test } from "@playwright/test";

test("sign-in page renders (English)", async ({ page }) => {
  const response = await page.goto("/sign-in");
  expect(response?.ok()).toBeTruthy();
  await expect(
    page.getByRole("heading", { name: /welcome back/i }),
  ).toBeVisible();
});

test("Bulgarian locale is served from the prefixed route", async ({ page }) => {
  const response = await page.goto("/bg/sign-in");
  expect(response?.ok()).toBeTruthy();
  await expect(
    page.getByRole("heading", { name: /добре дошли/i }),
  ).toBeVisible();
});
