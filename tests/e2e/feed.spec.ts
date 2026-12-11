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

async function createGroup(page: Page, name: string) {
  await page.goto("/home");
  await page.getByRole("link", { name: "Start a group" }).click();
  await page.getByLabel("Group name").fill(name);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  return page.url().match(/\/g\/([^/]+)/)![1];
}

test("post to two groups, comment, reply and love", async ({
  page,
}, testInfo) => {
  const run = `${testInfo.project.name}-${Date.now()}`;
  await page.goto("/home");
  await signIn(page, `poster-${run}@example.test`);
  await page.getByLabel("Your name").fill("Nell Harper");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Your groups" }),
  ).toBeVisible();

  const first = await createGroup(page, `Harper A ${run.slice(-5)}`);
  const second = await createGroup(page, `Harper B ${run.slice(-5)}`);

  await page.goto(`/g/${first}`);
  await expect(page.getByText("Nothing shared yet")).toBeVisible();
  await page.getByLabel("What's new?").fill("Pancakes at the cabin");
  await page.getByText("Share with more groups").click();
  await page.getByLabel(`Harper B ${run.slice(-5)}`).check();
  await page.getByRole("button", { name: "Share" }).click();
  await expect(page.getByText("Shared with 2 groups.")).toBeVisible();

  const post = page.getByRole("article", { name: "Post by Nell Harper" });
  await expect(post.getByText("Pancakes at the cabin")).toBeVisible();

  await post.getByPlaceholder("Write a comment").fill("Save me one");
  await post.getByRole("button", { name: "Comment" }).click();
  await expect(post.getByText("Save me one")).toBeVisible();

  await post.locator("summary", { hasText: "Reply to Nell Harper" }).click();
  await post.getByPlaceholder("Reply to Nell Harper").fill("Done");
  await post.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(post.getByText("Done", { exact: true })).toBeVisible();

  await post.getByRole("button", { name: "Love" }).click();
  await expect(post.getByRole("button", { name: "Loved" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // The copy in the other group is separate: no comments came along.
  await page.goto(`/g/${second}`);
  const copy = page.getByRole("article", { name: "Post by Nell Harper" });
  await expect(copy.getByText("Pancakes at the cabin")).toBeVisible();
  await expect(copy.getByText("Save me one")).toHaveCount(0);
});
