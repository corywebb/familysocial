import "server-only";

import type { createClient } from "@/lib/supabase/server";

import { encodeCursor, PAGE_SIZE, threadComments, type Cursor } from "./schema";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

const nameOf = (p: { display_name: string | null } | null | undefined) =>
  p?.display_name?.trim() || "Someone";

/**
 * One page of a group's feed, newest first (no ranking). Includes comments,
 * tags and only the caller's own reactions; there are no public like counts.
 */
export async function listFeed(
  supabase: ServerClient,
  groupId: string,
  userId: string,
  cursor: Cursor | null,
) {
  let q = supabase
    .from("posts")
    .select(
      `id, kind, body, place, link_url, share_id, created_at, author_id,
       author:profiles!posts_author_id_fkey(display_name),
       post_tags(user_id, profiles(display_name)),
       comments(id, parent_id, body, created_at, author_id, deleted_at, author:profiles!comments_author_id_fkey(display_name)),
       reactions(emoji, user_id)`,
    )
    .eq("group_id", groupId)
    .eq("reactions.user_id", userId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(PAGE_SIZE + 1);
  if (cursor) {
    q = q.or(
      `created_at.lt."${cursor.createdAt}",and(created_at.eq."${cursor.createdAt}",id.lt.${cursor.id})`,
    );
  }
  const { data, error } = await q;
  if (error) throw error;

  const page = data.slice(0, PAGE_SIZE);
  const last = page.at(-1);
  const nextCursor =
    data.length > PAGE_SIZE && last
      ? encodeCursor({ createdAt: last.created_at, id: last.id })
      : null;

  const posts = page.map((p) => ({
    id: p.id,
    kind: p.kind as "post" | "status",
    body: p.body,
    place: p.place,
    linkUrl: p.link_url,
    createdAt: p.created_at,
    authorId: p.author_id,
    authorName: nameOf(p.author),
    tags: p.post_tags.map((t) => ({
      userId: t.user_id,
      name: nameOf(t.profiles),
    })),
    loved: p.reactions.some((r) => r.user_id === userId),
    comments: threadComments(
      p.comments
        .filter((c) => !c.deleted_at)
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((c) => ({
          id: c.id,
          parentId: c.parent_id,
          body: c.body,
          createdAt: c.created_at,
          authorId: c.author_id,
          authorName: nameOf(c.author),
        })),
    ),
  }));
  return { posts, nextCursor };
}

export type FeedPost = Awaited<ReturnType<typeof listFeed>>["posts"][number];
