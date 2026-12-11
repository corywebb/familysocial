import { expect, test } from "@playwright/test";

test("landing page renders with a large enough sign-in button", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /keep what matters/ }),
  ).toBeVisible();

  const signIn = page.getByRole("link", { name: "Sign in" });
  const box = await signIn.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

  // No horizontal scrolling at phone width.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
});
