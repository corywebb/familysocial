import "server-only";

import type { createClient } from "@/lib/supabase/server";

import {
  dateRange,
  monthRange,
  onThisDayRanges,
  resultHref,
  type SearchFilters,
  type SearchKind,
} from "./schema";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

const nameOf = (p: { display_name: string | null } | null | undefined) =>
  p?.display_name?.trim() || "Someone";

/**
 * Full-text search through the security-invoker RPC, so RLS limits results to
 * groups the caller belongs to. `groupIds` defaults to the current group.
 */
export async function searchContent(
  supabase: ServerClient,
  groupIds: string[],
  filters: SearchFilters,
  timeZone: string,
) {
  if (!filters.q || groupIds.length === 0) return [];
  const { from, to } = dateRange(filters, timeZone);
  const { data, error } = await supabase.rpc("search_content", {
    p_group_ids: groupIds,
    p_query: filters.q,
    p_types: filters.type ? [filters.type] : undefined,
    p_from: from ?? undefined,
    p_to: to ?? undefined,
    p_person: filters.person,
  });
  if (error) throw error;

  // Comments open their parent's page: look up what they hang off.
  const commentIds = data.filter((r) => r.kind === "comment").map((r) => r.id);
  const authorIds = [...new Set(data.map((r) => r.author_id))];
  const [parents, authors] = await Promise.all([
    commentIds.length
      ? supabase
          .from("comments")
          .select(
            "id, post_id, event_id, media_id, discussion_id, post:posts(created_at)",
          )
          .in("id", commentIds)
      : Promise.resolve({ data: [] as never[] }),
    authorIds.length
      ? supabase.from("profiles").select("id, display_name").in("id", authorIds)
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const parentById = new Map((parents.data ?? []).map((c) => [c.id, c]));
  const authorById = new Map((authors.data ?? []).map((a) => [a.id, a]));

  return data.map((r) => {
    const p = parentById.get(r.id);
    return {
      kind: r.kind as SearchKind,
      id: r.id,
      groupId: r.group_id,
      title: r.title,
      snippet: r.snippet,
      createdAt: r.created_at,
      authorName: nameOf(authorById.get(r.author_id)),
      href: resultHref(
        r,
        p && { ...p, parent_created_at: p.post?.created_at ?? undefined },
      ),
    };
  });
}

export type SearchResult = Awaited<ReturnType<typeof searchContent>>[number];

/**
 * Posts and events from earlier years on today's month/day in the viewer's
 * zone. Uses the per-request client, so RLS applies.
 */
export async function listOnThisDay(
  supabase: ServerClient,
  groupId: string,
  timeZone: string,
  now = new Date(),
) {
  // Look back 25 years: older family memories can be shared in.
  const ranges = onThisDayRanges(now, timeZone, now.getUTCFullYear() - 25);
  if (ranges.length === 0) return [];
  const orFor = (col: string) =>
    ranges
      .map((r) => `and(${col}.gte."${r.from}",${col}.lt."${r.to}")`)
      .join(",");

  const [posts, events] = await Promise.all([
    supabase
      .from("posts")
      .select(
        "id, body, created_at, author:profiles!posts_author_id_fkey(display_name)",
      )
      .eq("group_id", groupId)
      .or(orFor("created_at"))
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("events")
      .select("id, title, starts_at, all_day")
      .eq("group_id", groupId)
      .or(orFor("starts_at"))
      .order("starts_at", { ascending: false })
      .limit(10),
  ]);
  if (posts.error) throw posts.error;
  if (events.error) throw events.error;

  return [
    ...posts.data.map((p) => ({
      kind: "post" as const,
      id: p.id,
      at: p.created_at,
      text: p.body ?? "",
      authorName: nameOf(p.author),
    })),
    ...events.data.map((e) => ({
      kind: "event" as const,
      id: e.id,
      at: e.starts_at,
      text: e.title,
      authorName: null,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

export type Memory = Awaited<ReturnType<typeof listOnThisDay>>[number];

const TIMELINE_CAP = 5000;

/** Timestamps of a group's posts, events and albums, for year → month counts. */
export async function listTimelineStamps(
  supabase: ServerClient,
  groupId: string,
) {
  const [posts, events, albums] = await Promise.all([
    supabase
      .from("posts")
      .select("created_at")
      .eq("group_id", groupId)
      .limit(TIMELINE_CAP),
    supabase
      .from("events")
      .select("starts_at")
      .eq("group_id", groupId)
      .limit(TIMELINE_CAP),
    supabase
      .from("albums")
      .select("created_at")
      .eq("group_id", groupId)
      .limit(TIMELINE_CAP),
  ]);
  for (const r of [posts, events, albums]) if (r.error) throw r.error;
  return [
    ...(posts.data ?? []).map((p) => ({
      at: p.created_at,
      kind: "posts" as const,
    })),
    ...(events.data ?? []).map((e) => ({
      at: e.starts_at,
      kind: "events" as const,
    })),
    ...(albums.data ?? []).map((a) => ({
      at: a.created_at,
      kind: "albums" as const,
    })),
  ];
}

/** Everything in one calendar month (viewer's zone), oldest first. */
export async function listMonth(
  supabase: ServerClient,
  groupId: string,
  year: number,
  month: number,
  timeZone: string,
) {
  const { from, to } = monthRange(year, month, timeZone);
  const [posts, events, albums] = await Promise.all([
    supabase
      .from("posts")
      .select(
        "id, body, created_at, author:profiles!posts_author_id_fkey(display_name)",
      )
      .eq("group_id", groupId)
      .gte("created_at", from)
      .lt("created_at", to)
      .order("created_at")
      .limit(200),
    supabase
      .from("events")
      .select("id, title, starts_at, all_day")
      .eq("group_id", groupId)
      .gte("starts_at", from)
      .lt("starts_at", to)
      .order("starts_at")
      .limit(200),
    supabase
      .from("albums")
      .select("id, title, created_at")
      .eq("group_id", groupId)
      .gte("created_at", from)
      .lt("created_at", to)
      .order("created_at")
      .limit(200),
  ]);
  for (const r of [posts, events, albums]) if (r.error) throw r.error;
  return {
    posts: (posts.data ?? []).map((p) => ({
      id: p.id,
      body: p.body ?? "",
      createdAt: p.created_at,
      authorName: nameOf(p.author),
    })),
    events: (events.data ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      startsAt: e.starts_at,
      allDay: e.all_day,
    })),
    albums: (albums.data ?? []).map((a) => ({
      id: a.id,
      title: a.title,
      createdAt: a.created_at,
    })),
  };
}
