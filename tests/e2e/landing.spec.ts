import { expect, test } from "@playwright/test";

test("landing page renders with a large enough sign-in button", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "familysocial" }),
  ).toBeVisible();

  const button = page.getByRole("button", { name: /sign in/i });
  const box = await button.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

  // No horizontal scrolling at phone width.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
});
