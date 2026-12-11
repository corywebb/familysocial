import { describe, expect, it } from "vitest";

import { CodeInput, EmailInput } from "./auth/schema";
import { CreateGroupInput, ChangeRoleInput } from "./groups/schema";
import { ProfileInput } from "./profiles/schema";

describe("auth schemas", () => {
  it("normalizes email", () => {
    expect(EmailInput.parse({ email: "  Jen@Example.TEST " }).email).toBe(
      "jen@example.test",
    );
    expect(EmailInput.safeParse({ email: "not an email" }).success).toBe(false);
  });

  it("accepts a 6-digit code with spaces", () => {
    expect(
      CodeInput.parse({ email: "a@example.test", code: "123 456" }).code,
    ).toBe("123456");
    expect(
      CodeInput.safeParse({ email: "a@example.test", code: "12345" }).success,
    ).toBe(false);
  });
});

describe("profile schema", () => {
  it("trims names and validates time zones", () => {
    const parsed = ProfileInput.parse({
      displayName: "  Grandma Rose ",
      timezone: "America/Chicago",
    });
    expect(parsed.displayName).toBe("Grandma Rose");
    expect(
      ProfileInput.safeParse({ displayName: "x", timezone: "Mars/Olympus" })
        .success,
    ).toBe(false);
    expect(
      ProfileInput.safeParse({ displayName: "   ", timezone: "UTC" }).success,
    ).toBe(false);
  });
});

describe("group schemas", () => {
  it("requires a name and defaults to family", () => {
    expect(CreateGroupInput.parse({ name: "Parker Family" }).type).toBe(
      "family",
    );
    expect(CreateGroupInput.safeParse({ name: " " }).success).toBe(false);
    expect(
      CreateGroupInput.safeParse({ name: "x", type: "company" }).success,
    ).toBe(false);
  });

  it("never lets a client grant ownership", () => {
    expect(
      ChangeRoleInput.safeParse({
        groupId: crypto.randomUUID(),
        userId: crypto.randomUUID(),
        role: "owner",
      }).success,
    ).toBe(false);
  });
});
