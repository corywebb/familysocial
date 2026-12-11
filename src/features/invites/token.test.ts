import { describe, expect, it } from "vitest";

import { InviteToken } from "./schema";
import { generateInviteToken, hashInviteToken } from "./token";

describe("invite tokens", () => {
  it("are 43-char base64url strings with a 64-char hex hash", () => {
    const { token, hash } = generateInviteToken();
    expect(InviteToken.safeParse(token).success).toBe(true);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInviteToken(token)).toBe(hash);
  });

  it("are unique", () => {
    const tokens = new Set(
      Array.from({ length: 100 }, () => generateInviteToken().token),
    );
    expect(tokens.size).toBe(100);
  });

  it("rejects malformed tokens", () => {
    for (const bad of ["", "short", "a".repeat(44), "a".repeat(42) + "/"]) {
      expect(InviteToken.safeParse(bad).success).toBe(false);
    }
  });
});
