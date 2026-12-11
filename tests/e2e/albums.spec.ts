import { expect, test, type Page } from "@playwright/test";

import { latestSignInCode } from "./support/mailpit";

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "needs the local Mailpit inbox");

// 1x1 white JPEG.
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64",
);

async function signIn(page: Page, email: string) {
  await page.getByLabel("Your email").fill(email);
  const sentAt = new Date();
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByLabel(/Enter the code we sent/)).toBeVisible();
  const code = await latestSignInCode(email, sentAt);
  await page.getByLabel(/Enter the code we sent/).fill(code);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("make an album, upload photos, view and page through them", async ({
  page,
}, testInfo) => {
  const run = `${testInfo.project.name}-${Date.now()}`;
  await page.goto("/home");
  await signIn(page, `albums-${run}@example.test`);
  await page.getByLabel("Your name").fill("Ada Lindqvist");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("link", { name: "Start a group" }).click();
  await page.getByLabel("Group name").fill(`Lindqvist ${run.slice(-5)}`);
  await page.getByRole("button", { name: "Create group" }).click();

  await expect(
    page.getByRole("heading", { name: `Lindqvist ${run.slice(-5)}` }),
  ).toBeVisible();
  const groupId = page.url().match(/\/g\/([^/]+)/)![1];
  await page.goto(`/g/${groupId}/albums`);
  await expect(
    page.getByText(/Storage: 0 bytes of 5\.0 GB used/),
  ).toBeVisible();
  await page.getByText("New album").click();
  await page.getByLabel("Album name").fill("Summer at the lake");
  await page.getByRole("button", { name: "Make album" }).click();
  await expect(
    page.getByRole("heading", { name: "Summer at the lake" }),
  ).toBeVisible();
  await expect(page.getByText("No photos yet")).toBeVisible();

  await page.getByLabel("Add photos and videos").setInputFiles([
    { name: "one.jpg", mimeType: "image/jpeg", buffer: JPEG },
    { name: "two.jpg", mimeType: "image/jpeg", buffer: JPEG },
  ]);
  const uploads = page.getByRole("list", { name: "Uploads" });
  await expect(uploads.getByText("Done")).toHaveCount(2);

  const grid = page.getByRole("list", { name: "Photos and videos" });
  await expect(grid.getByRole("button")).toHaveCount(2);
  await grid.getByRole("button").first().click();
  const viewer = page.getByRole("dialog", { name: "Photo 1 of 2" });
  await expect(viewer).toBeVisible();
  await expect(
    viewer.getByRole("button", { name: "Original (includes photo details)" }),
  ).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("dialog", { name: "Photo 2 of 2" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("link", { name: "All albums" }).click();
  await expect(page.getByText("2 items")).toBeVisible();
});
