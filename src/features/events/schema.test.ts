import { describe, expect, it } from "vitest";

import { isoToZonedLocal, zonedLocalToIso } from "@/lib/dates";

import {
  CreateEventInput,
  SetRsvpInput,
  isInPhotoPromptWindow,
  photoPromptWindow,
} from "./schema";

const groupId = "6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f";
const eventId = "7a1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f";

describe("CreateEventInput", () => {
  const base = {
    groupId,
    title: " Soccer game ",
    startsAt: "2026-12-12T09:00",
  };

  it("trims and fills optional fields", () => {
    const r = CreateEventInput.parse({ ...base, description: "", endsAt: "" });
    expect(r).toMatchObject({
      title: "Soccer game",
      description: null,
      location: null,
      endsAt: null,
      allDay: false,
    });
  });

  it("requires a title and a start", () => {
    expect(CreateEventInput.safeParse({ ...base, title: "  " }).success).toBe(
      false,
    );
    expect(CreateEventInput.safeParse({ ...base, startsAt: "" }).success).toBe(
      false,
    );
  });

  it("rejects an end before the start", () => {
    const r = CreateEventInput.safeParse({
      ...base,
      endsAt: "2026-12-12T08:00",
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe(
      "The end can't be before the start.",
    );
  });

  it("rejects a bad group id", () => {
    expect(CreateEventInput.safeParse({ ...base, groupId: "x" }).success).toBe(
      false,
    );
  });
});

describe("SetRsvpInput", () => {
  it("accepts only going, maybe, no", () => {
    expect(
      SetRsvpInput.safeParse({ groupId, eventId, status: "maybe" }).success,
    ).toBe(true);
    expect(
      SetRsvpInput.safeParse({ groupId, eventId, status: "yes" }).success,
    ).toBe(false);
  });
});

describe("photo prompt window", () => {
  const now = new Date("2026-12-10T20:00:00Z");

  it("spans 24h ago to 2h ago", () => {
    expect(photoPromptWindow(now)).toEqual({
      endedAfter: "2026-12-09T20:00:00.000Z",
      endedBefore: "2026-12-10T18:00:00.000Z",
    });
  });

  it("includes events that ended between 2 and 24 hours ago", () => {
    expect(isInPhotoPromptWindow("2026-12-10T18:00:00Z", now)).toBe(true);
    expect(isInPhotoPromptWindow("2026-12-10T10:00:00Z", now)).toBe(true);
    expect(isInPhotoPromptWindow("2026-12-09T20:00:00Z", now)).toBe(true);
  });

  it("excludes events that ended too recently or too long ago", () => {
    expect(isInPhotoPromptWindow("2026-12-10T19:00:00Z", now)).toBe(false);
    expect(isInPhotoPromptWindow("2026-12-09T19:59:00Z", now)).toBe(false);
    expect(isInPhotoPromptWindow("2026-12-11T10:00:00Z", now)).toBe(false);
  });
});

describe("zoned times", () => {
  it("converts wall-clock time in a zone to UTC and back", () => {
    expect(zonedLocalToIso("2026-12-12T09:00", "America/Chicago")).toBe(
      "2026-12-12T15:00:00.000Z",
    );
    expect(zonedLocalToIso("2026-07-04T18:30", "America/New_York")).toBe(
      "2026-07-04T22:30:00.000Z",
    );
    expect(isoToZonedLocal("2026-12-12T15:00:00.000Z", "America/Chicago")).toBe(
      "2026-12-12T09:00",
    );
  });
});
