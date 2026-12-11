import "server-only";

import { headers } from "next/headers";
import { after } from "next/server";

import type { createClient } from "@/lib/supabase/server";

import {
  audience,
  commentRecipients,
  type NotificationRow,
  type NotificationType,
} from "./schema";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

async function appOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto =
    h.get("x-forwarded-proto") ??
    (host?.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * Run fan-out after the response is sent, with the caller's own client, so
 * RLS checks every insert (actor = caller, recipient in the same group).
 * Then nudge the push sender; the per-minute cron is the fallback.
 */
export async function afterFanout(work: () => Promise<void>) {
  const origin = await appOrigin();
  after(async () => {
    try {
      await work();
    } catch (e) {
      console.error("notifications: fan-out failed", e);
    }
    const secret = process.env.CRON_SECRET;
    if (!secret) return;
    try {
      await fetch(`${origin}/api/cron/push`, {
        headers: { Authorization: `Bearer ${secret}` },
      });
    } catch {
      // The cron picks these up within a minute.
    }
  });
}

/** Insert notifications as the caller. No `.select()`: recipients' rows aren't readable by the actor. */
export async function insertNotifications(
  supabase: ServerClient,
  rows: NotificationRow[],
) {
  if (!rows.length) return;
  const { error } = await supabase.from("notifications").insert(rows);
  if (error) console.error("notifications: insert failed", error.code);
}

async function memberIds(supabase: ServerClient, groupId: string) {
  const { data } = await supabase
    .from("group_members")
    .select("user_id")
    .eq("group_id", groupId);
  return (data ?? []).map((m) => m.user_id);
}

function rowsFor(
  userIds: string[],
  groupId: string,
  type: NotificationType,
  subject: Record<string, string>,
): NotificationRow[] {
  return userIds.map((user_id) => ({
    user_id,
    group_id: groupId,
    type,
    subject,
  }));
}

/** New post: tagged people get "tag", everyone else in the group "new_post". */
export async function fanoutNewPosts(
  supabase: ServerClient,
  actorId: string,
  posts: { id: string; group_id: string }[],
  taggedByPost: Map<string, string[]>,
) {
  const rows: NotificationRow[] = [];
  for (const p of posts) {
    const tagged = audience(taggedByPost.get(p.id) ?? [], actorId);
    const others = audience(
      await memberIds(supabase, p.group_id),
      actorId,
      tagged,
    );
    rows.push(
      ...rowsFor(tagged, p.group_id, "tag", { post_id: p.id }),
      ...rowsFor(others, p.group_id, "new_post", { post_id: p.id }),
    );
  }
  await insertNotifications(supabase, rows);
}

/** Comment on a post: the post's author and, for a reply, the parent comment's author. */
export async function fanoutPostComment(
  supabase: ServerClient,
  actorId: string,
  input: {
    groupId: string;
    postId: string;
    parentId: string | null;
    commentId: string;
  },
) {
  const [{ data: post }, parent] = await Promise.all([
    supabase
      .from("posts")
      .select("author_id")
      .eq("id", input.postId)
      .maybeSingle(),
    parentAuthor(supabase, input.parentId),
  ]);
  const recipients = commentRecipients({
    actorId,
    contentAuthorId: post?.author_id ?? null,
    parentAuthorId: parent,
  });
  await insertNotifications(
    supabase,
    recipients.map((r) => ({
      user_id: r.userId,
      group_id: input.groupId,
      type: r.type,
      subject: { post_id: input.postId, comment_id: input.commentId },
    })),
  );
}

/**
 * Discussion reply: the topic's starter gets "discussion_reply", a replied-to
 * person gets "reply". Other followers aren't reachable yet: their follow rows
 * are private to them under RLS (needs a security-definer helper).
 */
export async function fanoutDiscussionReply(
  supabase: ServerClient,
  actorId: string,
  input: {
    groupId: string;
    discussionId: string;
    parentId: string | null;
    commentId: string;
  },
) {
  const [{ data: topic }, parent] = await Promise.all([
    supabase
      .from("discussions")
      .select("created_by")
      .eq("id", input.discussionId)
      .maybeSingle(),
    parentAuthor(supabase, input.parentId),
  ]);
  const subject = {
    discussion_id: input.discussionId,
    comment_id: input.commentId,
  };
  const rows: NotificationRow[] = [];
  if (parent && parent !== actorId)
    rows.push({
      user_id: parent,
      group_id: input.groupId,
      type: "reply",
      subject,
    });
  const starter = topic?.created_by;
  if (starter && starter !== actorId && starter !== parent)
    rows.push({
      user_id: starter,
      group_id: input.groupId,
      type: "discussion_reply",
      subject,
    });
  await insertNotifications(supabase, rows);
}

export async function fanoutNewEvent(
  supabase: ServerClient,
  actorId: string,
  input: { groupId: string; eventId: string },
) {
  const others = audience(await memberIds(supabase, input.groupId), actorId);
  await insertNotifications(
    supabase,
    rowsFor(others, input.groupId, "new_event", { event_id: input.eventId }),
  );
}

async function parentAuthor(supabase: ServerClient, parentId: string | null) {
  if (!parentId) return null;
  const { data } = await supabase
    .from("comments")
    .select("author_id")
    .eq("id", parentId)
    .maybeSingle();
  return data?.author_id ?? null;
}
