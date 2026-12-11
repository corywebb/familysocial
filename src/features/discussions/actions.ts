"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { fail, firstIssue, type ActionState } from "@/lib/action-state";
import {
  afterFanout,
  fanoutDiscussionReply,
} from "@/features/notifications/fanout";
import { AccessError, requireAdmin, requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import {
  CreateTopicInput,
  PostReplyInput,
  TopicFlagInput,
  TopicRefInput,
} from "./schema";

const noAccess = (e: unknown) =>
  e instanceof AccessError
    ? fail(e.message)
    : fail("Something went wrong. Try again.");

const field = (fd: FormData, name: string) => fd.get(name) ?? undefined;

const topicPath = (groupId: string, discussionId: string) =>
  `/g/${groupId}/discussions/${discussionId}`;

function refresh(groupId: string, discussionId?: string) {
  revalidatePath(`/g/${groupId}/discussions`);
  if (discussionId) revalidatePath(topicPath(groupId, discussionId));
}

export async function createTopic(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = CreateTopicInput.safeParse({
    groupId: field(formData, "groupId"),
    title: field(formData, "title"),
    body: field(formData, "body"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { groupId, title, body } = parsed.data;

  const supabase = await createClient();
  try {
    await requireMember(supabase, groupId);
  } catch (e) {
    return noAccess(e);
  }

  // created_by defaults to auth.uid(); the creator auto-follows via trigger.
  const { data, error } = await supabase
    .from("discussions")
    .insert({ group_id: groupId, title, body })
    .select("id")
    .single();
  if (error) return fail("We couldn't start the topic. Try again.");

  refresh(groupId);
  redirect(topicPath(groupId, data.id));
}

export async function postReply(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = PostReplyInput.safeParse({
    groupId: field(formData, "groupId"),
    discussionId: field(formData, "discussionId"),
    parentId: field(formData, "parentId") ?? null,
    body: field(formData, "body"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { groupId, discussionId, parentId, body } = parsed.data;

  const supabase = await createClient();
  let actorId: string;
  try {
    ({ id: actorId } = await requireMember(supabase, groupId));
  } catch (e) {
    return noAccess(e);
  }

  // author_id defaults to auth.uid(); the trigger bumps activity and follows the topic.
  const { data: reply, error } = await supabase
    .from("comments")
    .insert({
      group_id: groupId,
      discussion_id: discussionId,
      parent_id: parentId,
      body,
    })
    .select("id")
    .single();
  if (error) return fail("We couldn't post your reply. Try again.");

  await afterFanout(() =>
    fanoutDiscussionReply(supabase, actorId, {
      groupId,
      discussionId,
      parentId: parentId ?? null,
      commentId: reply.id,
    }),
  );

  refresh(groupId, discussionId);
  return { ok: true, message: "Reply posted." };
}

export async function pinTopic(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = TopicFlagInput.safeParse({
    groupId: field(formData, "groupId"),
    discussionId: field(formData, "discussionId"),
    value: field(formData, "value"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { groupId, discussionId, value } = parsed.data;

  const supabase = await createClient();
  try {
    await requireAdmin(supabase, groupId);
  } catch (e) {
    return noAccess(e);
  }

  const { data, error } = await supabase
    .from("discussions")
    .update({ pinned: value })
    .eq("id", discussionId)
    .eq("group_id", groupId)
    .select("id");
  if (error || !data?.length)
    return fail("We couldn't change the pin. Try again.");

  refresh(groupId, discussionId);
  return { ok: true, message: value ? "Topic pinned." : "Topic unpinned." };
}

export async function resolveTopic(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = TopicFlagInput.safeParse({
    groupId: field(formData, "groupId"),
    discussionId: field(formData, "discussionId"),
    value: field(formData, "value"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { groupId, discussionId, value } = parsed.data;

  const supabase = await createClient();
  try {
    await requireMember(supabase, groupId);
  } catch (e) {
    return noAccess(e);
  }

  // RLS allows only the creator or an admin; zero rows updated means no permission.
  const { data, error } = await supabase
    .from("discussions")
    .update({ resolved_at: value ? new Date().toISOString() : null })
    .eq("id", discussionId)
    .eq("group_id", groupId)
    .select("id");
  if (error) return fail("We couldn't update the topic. Try again.");
  if (!data?.length)
    return fail(
      "Only the person who started this topic or an admin can do that.",
    );

  refresh(groupId, discussionId);
  return { ok: true, message: value ? "Marked as resolved." : "Reopened." };
}

/** Sets the caller's follow row. Update first, then insert, so only granted columns are written. */
async function setFollow(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  groupId: string,
  discussionId: string,
  muted: boolean,
) {
  const { data, error } = await supabase
    .from("discussion_follows")
    .update({ muted })
    .eq("discussion_id", discussionId)
    .eq("user_id", userId)
    .select("discussion_id");
  if (error) return false;
  if (data.length) return true;
  const { error: insertError } = await supabase
    .from("discussion_follows")
    .insert({
      group_id: groupId,
      discussion_id: discussionId,
      muted,
      last_read_at: new Date().toISOString(),
    });
  return !insertError;
}

export async function followTopic(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = TopicFlagInput.safeParse({
    groupId: field(formData, "groupId"),
    discussionId: field(formData, "discussionId"),
    value: field(formData, "value"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { groupId, discussionId, value } = parsed.data;

  const supabase = await createClient();
  let userId: string;
  try {
    userId = (await requireMember(supabase, groupId)).id;
  } catch (e) {
    return noAccess(e);
  }

  if (value) {
    if (!(await setFollow(supabase, userId, groupId, discussionId, false)))
      return fail("We couldn't follow this topic. Try again.");
  } else {
    const { error } = await supabase
      .from("discussion_follows")
      .delete()
      .eq("discussion_id", discussionId)
      .eq("user_id", userId);
    if (error) return fail("We couldn't stop following. Try again.");
  }

  refresh(groupId, discussionId);
  return { ok: true, message: value ? "Following." : "Not following." };
}

export async function muteTopic(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = TopicFlagInput.safeParse({
    groupId: field(formData, "groupId"),
    discussionId: field(formData, "discussionId"),
    value: field(formData, "value"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { groupId, discussionId, value } = parsed.data;

  const supabase = await createClient();
  let userId: string;
  try {
    userId = (await requireMember(supabase, groupId)).id;
  } catch (e) {
    return noAccess(e);
  }

  if (!(await setFollow(supabase, userId, groupId, discussionId, value)))
    return fail("We couldn't change that. Try again.");

  refresh(groupId, discussionId);
  return { ok: true, message: value ? "Muted." : "Unmuted." };
}

/** Called when a topic is viewed. Only touches an existing follow row, so viewing never auto-follows. */
export async function markRead(input: {
  groupId: string;
  discussionId: string;
}): Promise<ActionState> {
  const parsed = TopicRefInput.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { groupId, discussionId } = parsed.data;

  const supabase = await createClient();
  let userId: string;
  try {
    userId = (await requireMember(supabase, groupId)).id;
  } catch (e) {
    return noAccess(e);
  }

  const { error } = await supabase
    .from("discussion_follows")
    .update({ last_read_at: new Date().toISOString() })
    .eq("discussion_id", discussionId)
    .eq("user_id", userId);
  if (error) return fail("Something went wrong. Try again.");
  revalidatePath(`/g/${groupId}/discussions`);
  return { ok: true };
}
