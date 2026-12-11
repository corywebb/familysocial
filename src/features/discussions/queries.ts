import "server-only";

import type { createClient } from "@/lib/supabase/server";

import { buildThread, countUnread } from "./schema";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

const isUuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export type FollowState = "following" | "muted" | "none";

function followState(row: { muted: boolean } | null | undefined): FollowState {
  if (!row) return "none";
  return row.muted ? "muted" : "following";
}

/** Topics in a group: pinned first, then most recent activity. Unread counts only for followed, unmuted topics. */
export async function listTopics(
  supabase: ServerClient,
  groupId: string,
  userId: string,
) {
  const { data, error } = await supabase
    .from("discussions")
    .select(
      "id, title, pinned, resolved_at, last_activity_at, created_at, profiles!discussions_created_by_fkey(display_name)",
    )
    .eq("group_id", groupId)
    .order("pinned", { ascending: false })
    .order("last_activity_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(50);
  if (error) throw error;
  if (data.length === 0) return [];

  const ids = data.map((d) => d.id);
  const [{ data: follows }, { data: replies }] = await Promise.all([
    supabase
      .from("discussion_follows")
      .select("discussion_id, muted, last_read_at")
      .eq("user_id", userId)
      .in("discussion_id", ids),
    supabase
      .from("comments")
      .select("discussion_id, created_at, author_id")
      .in("discussion_id", ids)
      .is("deleted_at", null),
  ]);
  const followBy = new Map(follows?.map((f) => [f.discussion_id, f]));
  const repliesBy = new Map<string, { all: number; others: string[] }>();
  for (const r of replies ?? []) {
    if (!r.discussion_id) continue;
    const entry = repliesBy.get(r.discussion_id) ?? { all: 0, others: [] };
    entry.all += 1;
    if (r.author_id !== userId) entry.others.push(r.created_at);
    repliesBy.set(r.discussion_id, entry);
  }

  return data.map((d) => {
    const follow = followBy.get(d.id);
    const state = followState(follow);
    const counts = repliesBy.get(d.id) ?? { all: 0, others: [] };
    return {
      id: d.id,
      title: d.title,
      pinned: d.pinned,
      resolved: d.resolved_at !== null,
      lastActivityAt: d.last_activity_at,
      createdBy: d.profiles?.display_name ?? "A member",
      replyCount: counts.all,
      follow: state,
      unread: countUnread(
        counts.others,
        follow?.last_read_at ?? null,
        state === "following",
      ),
    };
  });
}

/** One topic with its threaded replies, or null if missing or not visible. */
export async function getTopic(
  supabase: ServerClient,
  groupId: string,
  discussionId: string,
  userId: string,
) {
  if (!isUuid(discussionId)) return null;
  const [{ data: topic }, { data: replies, error }, { data: follow }] =
    await Promise.all([
      supabase
        .from("discussions")
        .select(
          "id, group_id, title, body, pinned, resolved_at, created_by, created_at, last_activity_at, profiles!discussions_created_by_fkey(display_name)",
        )
        .eq("id", discussionId)
        .eq("group_id", groupId)
        .maybeSingle(),
      supabase
        .from("comments")
        .select(
          "id, parent_id, body, created_at, deleted_at, profiles!comments_author_id_fkey(display_name)",
        )
        .eq("discussion_id", discussionId)
        .eq("group_id", groupId)
        .order("created_at")
        .limit(500),
      supabase
        .from("discussion_follows")
        .select("muted, last_read_at")
        .eq("discussion_id", discussionId)
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
  if (!topic) return null;
  if (error) throw error;

  const thread = buildThread(
    (replies ?? []).map((r) => ({
      id: r.id,
      parentId: r.parent_id,
      authorName: r.profiles?.display_name ?? "A member",
      body: r.deleted_at ? "This reply was removed." : r.body,
      createdAt: r.created_at,
      deleted: r.deleted_at !== null,
    })),
  );

  return {
    id: topic.id,
    title: topic.title,
    body: topic.body,
    pinned: topic.pinned,
    resolved: topic.resolved_at !== null,
    createdBy: topic.created_by,
    createdByName: topic.profiles?.display_name ?? "A member",
    createdAt: topic.created_at,
    replyCount: replies?.length ?? 0,
    follow: followState(follow),
    thread,
  };
}
