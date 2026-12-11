import { describe, expect, it } from "vitest";

import { safeNextPath } from "./safe-next";

describe("safeNextPath", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/join/abc")).toBe("/join/abc");
    expect(safeNextPath("/g/1/members?x=1")).toBe("/g/1/members?x=1");
  });

  it("falls back for missing or off-site values", () => {
    for (const bad of [
      undefined,
      null,
      "",
      "https://evil.test",
      "//evil.test",
      "/\\evil.test",
      "javascript:alert(1)",
      "home",
      "/\tevil",
    ]) {
      expect(safeNextPath(bad)).toBe("/home");
    }
  });
});
