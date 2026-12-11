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

test("a new post shows a marigold dot and a plain notification", async ({
  browser,
}, testInfo) => {
  const run = `${testInfo.project.name}-${Date.now()}`;
  const groupName = `Penn family ${run.slice(-5)}`;

  const ownerCtx = await browser.newContext();
  const owner = await ownerCtx.newPage();
  await owner.goto("/home");
  await signIn(owner, `nowner-${run}@example.test`);
  await owner.getByLabel("Your name").fill("Ada Penn");
  await owner.getByRole("button", { name: "Continue" }).click();
  await owner.getByRole("link", { name: "Start a group" }).click();
  await owner.getByLabel("Group name").fill(groupName);
  await owner.getByRole("button", { name: "Create group" }).click();
  await owner.getByRole("button", { name: "Create invite link" }).click();
  const inviteUrl = await owner.getByLabel("Invite link").inputValue();

  const guestCtx = await browser.newContext();
  const guest = await guestCtx.newPage();
  await guest.goto(new URL(inviteUrl).pathname);
  await guest.getByRole("link", { name: "Sign in to join" }).click();
  await signIn(guest, `nguest-${run}@example.test`);
  await guest.getByLabel("Your name").fill("Uncle Bo");
  await guest.getByRole("button", { name: "Continue" }).click();
  await guest.getByRole("button", { name: `Join ${groupName}` }).click();
  await expect(
    guest.getByRole("heading", { name: groupName, exact: true }),
  ).toBeVisible();

  await guest.getByLabel("What's new?").fill("Fish fry on Saturday");
  await guest.getByRole("button", { name: "Share" }).click();
  await expect(guest.getByText("Shared.")).toBeVisible();

  // Fan-out runs after the response; reload until the dot shows.
  await expect(async () => {
    await owner.goto("/home");
    await expect(
      owner.getByTestId("notifications-link").filter({ visible: true }),
    ).toHaveAttribute("data-unread", "true");
  }).toPass({ timeout: 15_000 });

  await owner
    .getByTestId("notifications-link")
    .filter({ visible: true })
    .click();
  await expect(
    owner.getByRole("heading", { name: groupName, exact: true }),
  ).toBeVisible();
  await expect(owner.getByText(`1 new thing in ${groupName}`)).toBeVisible();
  await expect(owner.getByText("Uncle Bo shared a new post.")).toBeVisible();
  // No content text in the notification itself.
  await expect(owner.getByText("Fish fry on Saturday")).toHaveCount(0);

  await owner.getByRole("button", { name: "Mark all as read" }).click();
  await expect(
    owner.getByRole("button", { name: "Mark all as read" }),
  ).toHaveCount(0);
  await expect(
    owner.getByTestId("notifications-link").filter({ visible: true }),
  ).toHaveAttribute("data-unread", "false");

  // Per-group settings live in Settings.
  await owner.goto("/settings");
  await owner.getByRole("radio", { name: /Highlights/ }).check();
  await owner.getByRole("button", { name: `Save for ${groupName}` }).click();
  await expect(owner.getByText("Saved.")).toBeVisible();

  await ownerCtx.close();
  await guestCtx.close();
});
