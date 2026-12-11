import { expect, test, type Page } from "@playwright/test";

import { latestSignInCode } from "./support/mailpit";

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "needs the local Mailpit inbox");

async function signIn(page: Page, email: string) {
  await page.getByLabel("Your email").fill(email);
  const sentAt = new Date();
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByLabel(/Enter the code we sent/)).toBeVisible();
  const code = await latestSignInCode(email, sentAt);
  await page.getByLabel(/Enter the code we sent/).fill(code);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("search finds a post and highlights the match safely", async ({
  page,
}, testInfo) => {
  const run = `${testInfo.project.name}-${Date.now()}`;
  const word = `zebracake${Date.now().toString(36)}`;
  await page.goto("/home");
  await signIn(page, `searcher-${run}@example.test`);
  await page.getByLabel("Your name").fill("Ada Finch");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Your groups" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Start a group" }).click();
  const name = `Finch ${run.slice(-5)}`;
  await page.getByLabel("Group name").fill(name);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  const groupId = page.url().match(/\/g\/([^/]+)/)![1];
  await page.goto(`/g/${groupId}`);

  await page.getByLabel("What's new?").fill(`We baked a ${word} <b>today</b>`);
  await page.getByRole("button", { name: "Share" }).click();
  await expect(
    page.getByRole("article", { name: "Post by Ada Finch" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${groupId}/search`));
  await expect(page.getByText(/Look back through posts/)).toBeVisible();

  await page.getByLabel("Search memories").fill(word);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const results = page.getByRole("list", { name: "Search results" });
  await expect(results.locator("mark", { hasText: word })).toBeVisible();
  await expect(results.getByText("Post", { exact: true })).toBeVisible();

  await page.getByLabel("Search memories").fill("nothingmatchesthisword");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/Nothing found for/)).toBeVisible();

  await page.goto(`/g/${groupId}/timeline`);
  await expect(page.getByRole("heading", { name: "Look back" })).toBeVisible();
  await expect(page.getByText("1 post").first()).toBeVisible();
});
