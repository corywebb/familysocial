import { expect, type Browser, type Page } from "@playwright/test";

import { latestSignInCode } from "./mailpit";

export async function signIn(page: Page, email: string) {
  await page.getByLabel("Your email").fill(email);
  const sentAt = new Date();
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByLabel(/Enter the code we sent/)).toBeVisible();
  const code = await latestSignInCode(email, sentAt);
  await page.getByLabel(/Enter the code we sent/).fill(code);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

/** A brand-new user, named, who owns a new group. Returns the page on the group feed. */
export async function newOwnerWithGroup(
  browser: Browser,
  label: string,
  name: string,
  groupName: string,
) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/home");
  await signIn(page, `${label}-${Date.now()}@example.test`);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("link", { name: "Start a group" }).click();
  await page.getByLabel("Group name").fill(groupName);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(
    page.getByRole("heading", { name: groupName, level: 1 }),
  ).toBeVisible();
  return { ctx, page };
}
