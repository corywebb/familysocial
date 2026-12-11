import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  publicEnv: {
    NEXT_PUBLIC_SUPABASE_URL: "http://x",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "k",
  },
}));

const { isAppPath } = await import("./proxy");

describe("isAppPath", () => {
  it("matches signed-in areas", () => {
    for (const p of [
      "/home",
      "/groups/new",
      "/g/abc",
      "/g/abc/members",
      "/settings",
      "/welcome",
    ]) {
      expect(isAppPath(p)).toBe(true);
    }
  });

  it("leaves public pages alone", () => {
    for (const p of [
      "/",
      "/sign-in",
      "/join/abc",
      "/auth/confirm",
      "/homework",
      "/gx",
      "/groupsx",
    ]) {
      expect(isAppPath(p)).toBe(false);
    }
  });
});
