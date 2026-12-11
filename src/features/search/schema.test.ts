import { describe, expect, it } from "vitest";

import {
  bucketTimeline,
  dateRange,
  monthRange,
  onThisDayRanges,
  parseSearchFilters,
  parseSnippet,
  resultHref,
} from "./schema";

const g = "6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f";
const id = "7a1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f";

describe("parseSnippet", () => {
  it("splits on ts_headline marks", () => {
    expect(parseSnippet("the <b>soccer</b> game at <b>noon</b>")).toEqual([
      { text: "the ", mark: false },
      { text: "soccer", mark: true },
      { text: " game at ", mark: false },
      { text: "noon", mark: true },
    ]);
  });

  it("keeps any other HTML as plain text", () => {
    const parts = parseSnippet(
      "<img src=x onerror=alert(1)> <b>cake</b> <script>x()</script>",
    );
    expect(parts.map((p) => p.text).join("")).toBe(
      "<img src=x onerror=alert(1)> cake <script>x()</script>",
    );
    expect(parts.filter((p) => p.mark)).toEqual([{ text: "cake", mark: true }]);
  });

  it("handles empty, unmatched and unclosed marks", () => {
    expect(parseSnippet(null)).toEqual([]);
    expect(parseSnippet("plain")).toEqual([{ text: "plain", mark: false }]);
    expect(parseSnippet("a <b>open")).toEqual([
      { text: "a <b>open", mark: false },
    ]);
  });
});

describe("parseSearchFilters", () => {
  it("trims the query and drops bad values", () => {
    expect(
      parseSearchFilters({
        q: "  beach trip ",
        type: "nonsense",
        person: "not-a-uuid",
        from: "2025-13",
        to: "",
      }),
    ).toEqual({ q: "beach trip" });
  });

  it("keeps valid filters and takes the first of repeated params", () => {
    expect(
      parseSearchFilters({
        q: ["one", "two"],
        type: "event",
        person: id,
        from: "2025-06-01",
        to: "2025-06-30",
        scope: "all",
      }),
    ).toEqual({
      q: "one",
      type: "event",
      person: id,
      from: "2025-06-01",
      to: "2025-06-30",
      scope: "all",
    });
  });

  it("defaults to an empty query", () => {
    expect(parseSearchFilters({}).q).toBe("");
    expect(parseSearchFilters({ q: "x".repeat(500) }).q).toHaveLength(200);
  });
});

describe("dateRange", () => {
  it("makes the end date inclusive in the viewer's zone", () => {
    expect(
      dateRange({ from: "2025-06-01", to: "2025-06-30" }, "America/Chicago"),
    ).toEqual({
      from: "2025-06-01T05:00:00.000Z",
      to: "2025-07-01T05:00:00.000Z",
    });
    expect(dateRange({}, "UTC")).toEqual({ from: null, to: null });
  });

  it("rolls over the year", () => {
    expect(dateRange({ to: "2025-12-31" }).to).toBe("2026-01-01T00:00:00.000Z");
  });
});

describe("onThisDayRanges", () => {
  it("covers today's local date in earlier years", () => {
    // 03:00 UTC on Dec 11 is still Dec 10 in Chicago.
    const now = new Date("2026-12-11T03:00:00Z");
    const r = onThisDayRanges(now, "America/Chicago", 2024);
    expect(r).toEqual([
      {
        year: 2025,
        from: "2025-12-10T06:00:00.000Z",
        to: "2025-12-11T06:00:00.000Z",
      },
      {
        year: 2024,
        from: "2024-12-10T06:00:00.000Z",
        to: "2024-12-11T06:00:00.000Z",
      },
    ]);
  });

  it("skips Feb 29 in non-leap years", () => {
    const r = onThisDayRanges(new Date("2028-02-29T12:00:00Z"), "UTC", 2023);
    expect(r.map((x) => x.year)).toEqual([2024]);
  });
});

describe("monthRange and bucketTimeline", () => {
  it("bounds a month in the viewer's zone", () => {
    expect(monthRange(2025, 12, "UTC")).toEqual({
      from: "2025-12-01T00:00:00.000Z",
      to: "2026-01-01T00:00:00.000Z",
    });
  });

  it("buckets by local month, newest first", () => {
    const years = bucketTimeline(
      [
        // Jan 1 02:00 UTC is still Dec 31 in Chicago.
        { at: "2026-01-01T02:00:00Z", kind: "posts" },
        { at: "2025-12-15T12:00:00Z", kind: "events" },
        { at: "2026-03-02T12:00:00Z", kind: "albums" },
      ],
      "America/Chicago",
    );
    expect(years).toEqual([
      { year: 2026, months: [{ month: 3, posts: 0, events: 0, albums: 1 }] },
      { year: 2025, months: [{ month: 12, posts: 1, events: 1, albums: 0 }] },
    ]);
  });
});

describe("resultHref", () => {
  const at = "2025-06-01T12:00:00.000Z";
  it("links each kind to its page", () => {
    expect(resultHref({ kind: "event", id, group_id: g, created_at: at })).toBe(
      `/g/${g}/events/${id}`,
    );
    expect(
      resultHref({ kind: "discussion", id, group_id: g, created_at: at }),
    ).toBe(`/g/${g}/discussions/${id}`);
    expect(resultHref({ kind: "album", id, group_id: g, created_at: at })).toBe(
      `/g/${g}/albums/${id}`,
    );
    expect(
      resultHref({ kind: "post", id, group_id: g, created_at: at }),
    ).toMatch(new RegExp(`^/g/${g}\\?before=[\\w-]+#post-${id}$`));
  });

  it("sends comments to their parent", () => {
    const base = {
      post_id: null,
      event_id: null,
      media_id: null,
      discussion_id: null,
    };
    const c = { kind: "comment", id: "c", group_id: g, created_at: at };
    expect(resultHref(c, { ...base, event_id: id })).toBe(
      `/g/${g}/events/${id}`,
    );
    expect(resultHref(c, { ...base, discussion_id: id })).toBe(
      `/g/${g}/discussions/${id}`,
    );
    expect(resultHref(c, { ...base, post_id: id })).toBe(`/g/${g}#post-${id}`);
  });
});
