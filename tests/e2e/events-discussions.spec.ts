import { expect, test } from "@playwright/test";

import { newOwnerWithGroup } from "./support/session";

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "needs the local Mailpit inbox");

function localInput(daysAhead: number, hour: number) {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:00`;
}

test("add an event and RSVP going", async ({ browser }, testInfo) => {
  const group = `Reyes family ${testInfo.project.name}`;
  const { ctx, page } = await newOwnerWithGroup(
    browser,
    "events",
    "Nora Reyes",
    group,
  );

  await page.getByRole("link", { name: "Events", exact: true }).click();
  await page.getByRole("link", { name: "Add an event" }).click();
  await page.getByLabel("What is it?").fill("Ava's piano recital");
  await page.getByLabel("Starts").fill(localInput(5, 18));
  await page.getByLabel("Where (optional)").fill("Lincoln School auditorium");
  await page.getByRole("button", { name: "Add event" }).click();

  await expect(
    page.getByRole("heading", { name: "Ava's piano recital" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Going", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Going", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Going (1)" })).toBeVisible();
  await expect(page.getByText("Nora Reyes", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Events", exact: true }).click();
  await expect(page.getByText("Ava's piano recital")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await ctx.close();
});

test("start a topic and reply", async ({ browser }, testInfo) => {
  const group = `Okafor family ${testInfo.project.name}`;
  const { ctx, page } = await newOwnerWithGroup(
    browser,
    "topics",
    "Ben Okafor",
    group,
  );

  await page.getByRole("link", { name: "Discussions", exact: true }).click();
  await page.getByRole("link", { name: "New topic" }).click();
  await page.getByLabel("Title").fill("Thanksgiving: who brings what");
  await page.getByLabel("Details (optional)").fill("I can do the turkey.");
  await page.getByRole("button", { name: "Start topic" }).click();

  await expect(
    page.getByRole("heading", { name: "Thanksgiving: who brings what" }),
  ).toBeVisible();
  await page.getByLabel("Write a reply").fill("I'll bring two pies.");
  await page.getByRole("button", { name: "Post reply" }).click();
  await expect(page.getByText("I'll bring two pies.")).toBeVisible();

  await page.getByRole("link", { name: "Discussions", exact: true }).click();
  await expect(page.getByText("Thanksgiving: who brings what")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await ctx.close();
});
