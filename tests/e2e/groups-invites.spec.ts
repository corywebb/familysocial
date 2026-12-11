import { expect, test, type Page } from "@playwright/test";

import { latestSignInCode } from "./support/mailpit";

// Needs local Supabase (Mailpit) for sign-in codes.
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

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
}

test("create a group, invite by link, and the invitee joins", async ({
  browser,
}, testInfo) => {
  const run = `${testInfo.project.name}-${Date.now()}`;
  const ownerEmail = `owner-${run}@example.test`;
  const guestEmail = `guest-${run}@example.test`;
  const groupName = `Lane family ${run.slice(-5)}`;

  // Owner: sign up, name themselves, create a group, make an invite link.
  const ownerCtx = await browser.newContext();
  const owner = await ownerCtx.newPage();
  await owner.goto("/home");
  await expect(owner).toHaveURL(/\/sign-in\?next=%2Fhome/);
  await signIn(owner, ownerEmail);

  await expect(
    owner.getByText("What should your family call you?"),
  ).toBeVisible();
  await owner.getByLabel("Your name").fill("Martha Lane");
  await owner.getByRole("button", { name: "Continue" }).click();

  await expect(
    owner.getByRole("heading", { name: "Your groups" }),
  ).toBeVisible();
  await expect(owner.getByText("You're not in any groups yet.")).toBeVisible();
  await noSideScroll(owner);
  await owner.getByRole("link", { name: "Start a group" }).click();

  await owner.getByLabel("Group name").fill(groupName);
  await owner.getByRole("button", { name: "Create group" }).click();

  await expect(
    owner.getByRole("heading", { name: groupName, exact: true, level: 1 }),
  ).toBeVisible();
  await expect(
    owner.getByRole("heading", { name: "Now invite your family" }),
  ).toBeVisible();
  await owner.getByRole("button", { name: "Create invite link" }).click();
  const inviteUrl = await owner.getByLabel("Invite link").inputValue();
  expect(inviteUrl).toMatch(/\/join\/[A-Za-z0-9_-]{43}$/);
  await noSideScroll(owner);

  // Guest: open the link signed out, sign up, name themselves, join.
  const guestCtx = await browser.newContext();
  const guest = await guestCtx.newPage();
  await guest.goto(new URL(inviteUrl).pathname);
  await expect(
    guest.getByRole("heading", { name: "Martha Lane invited you" }),
  ).toBeVisible();
  await expect(guest.getByText(groupName)).toBeVisible();
  await noSideScroll(guest);
  await guest.getByRole("link", { name: "Sign in to join" }).click();

  await expect(
    guest.getByText("Sign in or create your account to accept the invite."),
  ).toBeVisible();
  await signIn(guest, guestEmail);
  await guest.getByLabel("Your name").fill("Cousin Ted");
  await guest.getByRole("button", { name: "Continue" }).click();

  await guest.getByRole("button", { name: `Join ${groupName}` }).click();
  await expect(
    guest.getByRole("heading", { name: groupName, exact: true, level: 1 }),
  ).toBeVisible();
  await expect(guest.getByText("Nothing shared yet")).toBeVisible();

  // Members see each other; a plain member gets no invite tools or settings tab.
  await guest.getByRole("link", { name: "Members" }).click();
  await expect(guest.getByRole("heading", { name: "2 members" })).toBeVisible();
  await expect(guest.getByText("Martha Lane", { exact: true })).toBeVisible();
  await expect(
    guest.getByRole("button", { name: "Create invite link" }),
  ).toHaveCount(0);
  await expect(
    guest.getByRole("link", { name: "Settings", exact: true }),
  ).toHaveCount(1); // account settings only
  await noSideScroll(guest);

  // The owner sees the new member and the link's use.
  await owner.reload();
  await expect(owner.getByRole("heading", { name: "2 members" })).toBeVisible();
  await expect(owner.getByText("Cousin Ted", { exact: true })).toBeVisible();
  await owner.getByText(/Invite links in use/).click();
  await expect(owner.getByText(/Used 1 time\./)).toBeVisible();

  // The owner turns the link off; it stops working for anyone new.
  await owner.getByRole("button", { name: "Turn off this link" }).click();
  await owner.getByRole("button", { name: "Turn it off" }).click();
  await expect(owner.getByText(/Invite links in use/)).toHaveCount(0);

  const strangerCtx = await browser.newContext();
  const stranger = await strangerCtx.newPage();
  await stranger.goto(new URL(inviteUrl).pathname);
  await expect(
    stranger.getByText("This invite link was turned off.", { exact: false }),
  ).toBeVisible();
  await expect(stranger.getByText(groupName)).toHaveCount(0);

  await Promise.all([ownerCtx.close(), guestCtx.close(), strangerCtx.close()]);
});

test("signed-out visitors can't see a group page", async ({ page }) => {
  await page.goto("/g/00000000-0000-4000-8000-000000000000");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
});
