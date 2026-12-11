import { describe, expect, it } from "vitest";

import {
  canStore,
  formatBytes,
  groupLimitsFor,
  memberState,
  planForSubscriptionStatus,
  plans,
  storageState,
} from "./plans";

describe("planForSubscriptionStatus", () => {
  it.each(["active", "trialing", "past_due"])("%s is paid", (s) => {
    expect(planForSubscriptionStatus(s)).toBe("paid");
  });
  it.each([
    "canceled",
    "unpaid",
    "incomplete",
    "incomplete_expired",
    "paused",
    null,
    undefined,
  ])("%s is free", (s) => {
    expect(planForSubscriptionStatus(s)).toBe("free");
  });
});

describe("groupLimitsFor", () => {
  it("writes paid storage and no member limit", () => {
    expect(groupLimitsFor("paid")).toEqual({
      plan: "paid",
      storage_limit_bytes: plans.paid.storageLimitBytes,
      member_limit: null,
    });
  });
  it("keeps the free member cap advisory so nobody is locked out", () => {
    expect(groupLimitsFor("free")).toEqual({
      plan: "free",
      storage_limit_bytes: 5 * 1024 ** 3,
      member_limit: null,
    });
  });
});

describe("storageState / canStore", () => {
  it("reports near full at 90% and full at the cap", () => {
    expect(storageState(89, 100)).toMatchObject({
      nearFull: false,
      full: false,
      percent: 89,
    });
    expect(storageState(90, 100)).toMatchObject({
      nearFull: true,
      full: false,
    });
    expect(storageState(100, 100)).toMatchObject({ full: true, percent: 100 });
    expect(storageState(150, 100).percent).toBe(100);
  });
  it("blocks an upload that would pass the cap", () => {
    expect(canStore(90, 100, 10)).toBe(true);
    expect(canStore(90, 100, 11)).toBe(false);
    expect(canStore(120, 100)).toBe(false);
  });
});

describe("memberState", () => {
  it("flags the free soft cap and never caps paid", () => {
    const cap = plans.free.memberLimit!;
    expect(memberState(cap - 1, "free").atLimit).toBe(false);
    expect(memberState(cap, "free").atLimit).toBe(true);
    expect(memberState(10_000, "paid").atLimit).toBe(false);
  });
});

it("formats bytes plainly", () => {
  expect(formatBytes(512)).toBe("512 bytes");
  expect(formatBytes(1.5 * 1024 ** 2)).toBe("1.5 MB");
  expect(formatBytes(5 * 1024 ** 3)).toBe("5 GB");
});
