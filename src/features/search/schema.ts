import { z } from "zod";

import { zonedLocalToIso } from "@/lib/dates";

export const SEARCH_KINDS = [
  "post",
  "comment",
  "discussion",
  "event",
  "album",
] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export const KIND_LABELS: Record<SearchKind, string> = {
  post: "Post",
  comment: "Comment",
  discussion: "Discussion",
  event: "Event",
  album: "Album",
};

const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);
/** Blank or invalid optional fields become undefined instead of failing the page. */
const loose = <T extends z.ZodType>(schema: T) =>
  z.preprocess(first, schema.optional().catch(undefined));

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Search page query string (GET form). Never throws: bad values are dropped. */
export const SearchFilters = z.object({
  q: z.preprocess(
    first,
    z
      .string()
      .catch("")
      .default("")
      .transform((s) => s.trim().slice(0, 200)),
  ),
  type: loose(z.enum(SEARCH_KINDS)),
  person: loose(z.uuid()),
  from: loose(day),
  to: loose(day),
  scope: loose(z.enum(["group", "all"])),
});
export type SearchFilters = z.infer<typeof SearchFilters>;

export function parseSearchFilters(raw: Record<string, unknown>) {
  return SearchFilters.parse(raw);
}

/** Date filters (YYYY-MM-DD in the viewer's zone) → [from, to) instants. "to" is inclusive. */
export function dateRange(
  f: Pick<SearchFilters, "from" | "to">,
  timeZone = "UTC",
) {
  const from = f.from ? zonedLocalToIso(`${f.from}T00:00`, timeZone) : null;
  let to: string | null = null;
  if (f.to) {
    const [y, m, d] = f.to.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    to = zonedLocalToIso(`${next}T00:00`, timeZone);
  }
  return { from, to };
}

export type SnippetPart = { text: string; mark: boolean };

/**
 * Splits a ts_headline snippet on its <b>…</b> marks. Every part is plain text,
 * rendered as React text nodes, so any HTML in the user's words stays inert.
 */
export function parseSnippet(
  snippet: string | null | undefined,
): SnippetPart[] {
  if (!snippet) return [];
  const parts: SnippetPart[] = [];
  const re = /<b>([\s\S]*?)<\/b>/g;
  let last = 0;
  for (const m of snippet.matchAll(re)) {
    if (m.index > last)
      parts.push({ text: snippet.slice(last, m.index), mark: false });
    if (m[1]) parts.push({ text: m[1], mark: true });
    last = m.index + m[0].length;
  }
  if (last < snippet.length)
    parts.push({ text: snippet.slice(last), mark: false });
  return parts;
}

export type CommentParent = {
  post_id: string | null;
  event_id: string | null;
  media_id: string | null;
  discussion_id: string | null;
};

/** A feed link that lands on the given post (cursor just above it). */
export function postHref(groupId: string, postId: string, createdAt?: string) {
  if (!createdAt) return `/g/${groupId}#post-${postId}`;
  const cursor = Buffer.from(
    JSON.stringify({
      createdAt,
      id: "ffffffff-ffff-4fff-bfff-ffffffffffff",
    }),
  ).toString("base64url");
  return `/g/${groupId}?before=${cursor}#post-${postId}`;
}

/** Where a search result opens. Comments open their parent's page. */
export function resultHref(
  r: { kind: string; id: string; group_id: string; created_at: string },
  parent?: CommentParent & { parent_created_at?: string },
): string {
  const g = r.group_id;
  switch (r.kind) {
    case "post":
      return postHref(g, r.id, r.created_at);
    case "event":
      return `/g/${g}/events/${r.id}`;
    case "discussion":
      return `/g/${g}/discussions/${r.id}`;
    case "album":
      return `/g/${g}/albums/${r.id}`;
    case "comment":
      if (parent?.post_id)
        return postHref(g, parent.post_id, parent.parent_created_at);
      if (parent?.event_id) return `/g/${g}/events/${parent.event_id}`;
      if (parent?.discussion_id)
        return `/g/${g}/discussions/${parent.discussion_id}`;
      if (parent?.media_id) return `/g/${g}/media/${parent.media_id}`;
      return `/g/${g}`;
    default:
      return `/g/${g}`;
  }
}

/** Year, month (1-12) and day in `timeZone` for an instant. */
export function zonedParts(iso: string | Date, timeZone = "UTC") {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date(iso));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * "On this day": for each earlier year back to `sinceYear`, the [start, end)
 * instants of today's month/day in the viewer's zone. Feb 29 is skipped in
 * years without one.
 */
export function onThisDayRanges(
  now: Date,
  timeZone: string,
  sinceYear: number,
) {
  const { year, month, day } = zonedParts(now, timeZone);
  const ranges: { year: number; from: string; to: string }[] = [];
  for (let y = year - 1; y >= sinceYear; y--) {
    const d = new Date(Date.UTC(y, month - 1, day));
    if (d.getUTCMonth() !== month - 1) continue;
    const next = new Date(Date.UTC(y, month - 1, day + 1));
    ranges.push({
      year: y,
      from: zonedLocalToIso(`${y}-${pad(month)}-${pad(day)}T00:00`, timeZone),
      to: zonedLocalToIso(
        `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}T00:00`,
        timeZone,
      ),
    });
  }
  return ranges;
}

/** [start, end) instants of a calendar month in the viewer's zone. */
export function monthRange(year: number, month: number, timeZone = "UTC") {
  const nextY = month === 12 ? year + 1 : year;
  const nextM = month === 12 ? 1 : month + 1;
  return {
    from: zonedLocalToIso(`${year}-${pad(month)}-01T00:00`, timeZone),
    to: zonedLocalToIso(`${nextY}-${pad(nextM)}-01T00:00`, timeZone),
  };
}

export const TimelineMonth = z.object({
  year: z.coerce.number().int().min(1970).max(3000),
  month: z.coerce.number().int().min(1).max(12),
});

export type TimelineCounts = { posts: number; events: number; albums: number };

/** Buckets timestamps into year → month counts in the viewer's zone, newest first. */
export function bucketTimeline(
  items: { at: string; kind: keyof TimelineCounts }[],
  timeZone = "UTC",
) {
  const years = new Map<number, Map<number, TimelineCounts>>();
  for (const it of items) {
    const { year, month } = zonedParts(it.at, timeZone);
    let months = years.get(year);
    if (!months) years.set(year, (months = new Map()));
    let c = months.get(month);
    if (!c) months.set(month, (c = { posts: 0, events: 0, albums: 0 }));
    c[it.kind]++;
  }
  return [...years.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, months]) => ({
      year,
      months: [...months.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([month, counts]) => ({ month, ...counts })),
    }));
}

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
