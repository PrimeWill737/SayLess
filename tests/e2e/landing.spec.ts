import { expect, test } from "@playwright/test";

test("landing page presents both game sections and room actions", async ({
  page,
}) => {
  const response = await page.goto("/");
  expect(response?.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response?.headers()["x-frame-options"]).toBe("DENY");
  await expect(
    page.getByRole("heading", { name: /Less scrolling/ }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "TABOO" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "THE MESSAGE" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Start a room/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Join a room/ })).toBeVisible();
});

for (const viewport of [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 414, height: 896 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
]) {
  test(`landing page has no horizontal overflow at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true);
  });
}
