"use server";

import { revalidatePath } from "next/cache";

import { fail, firstIssue, type ActionState } from "@/lib/action-state";
import { AccessError, requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import {
  AddCommentInput,
  CreatePostInput,
  DeletePostInput,
  LOVE,
  ToggleReactionInput,
} from "./schema";

const noAccess = (e: unknown) =>
  e instanceof AccessError
    ? fail(e.message)
    : fail("Something went wrong. Try again.");

const str = (fd: FormData, k: string) => fd.get(k) ?? undefined;

export async function createPost(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = CreatePostInput.safeParse({
    groupId: str(formData, "groupId"),
    kind: str(formData, "kind"),
    body: str(formData, "body"),
    place: str(formData, "place"),
    tags: formData.getAll("tags"),
    targets: formData.getAll("targets"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const input = parsed.data;

  const supabase = await createClient();
  try {
    // Every target must be one of the caller's groups. RLS checks each insert too.
    await Promise.all(input.targets.map((g) => requireMember(supabase, g)));
  } catch (e) {
    return noAccess(e);
  }

  // One row per group, inserted as the user, sharing one share_id.
  const shareId = crypto.randomUUID();
  const { data: rows, error } = await supabase
    .from("posts")
    .insert(
      input.targets.map((groupId) => ({
        group_id: groupId,
        kind: input.kind,
        body: input.body,
        place: input.place ?? null,
        share_id: shareId,
      })),
    )
    .select("id, group_id");
  if (error || !rows) return fail("We couldn't share that. Try again.");

  // Tags only work for people in that group; tag them where they belong.
  if (input.tags.length) {
    const results = await Promise.all(
      rows.flatMap((r) =>
        input.tags.map((userId) =>
          supabase
            .from("post_tags")
            .insert({ group_id: r.group_id, post_id: r.id, user_id: userId }),
        ),
      ),
    );
    // 42501 = the tagged person isn't in that group: expected, skipped.
    const failed = results.filter(
      (r) => r.error && r.error.code !== "42501",
    ).length;
    if (failed) console.error(`createPost: ${failed} tag insert(s) failed`);
  }

  for (const g of input.targets) revalidatePath(`/g/${g}`);
  const n = input.targets.length;
  return {
    ok: true,
    message: n > 1 ? `Shared with ${n} groups.` : "Shared.",
  };
}

export async function deletePost(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = DeletePostInput.safeParse({
    groupId: str(formData, "groupId"),
    postId: str(formData, "postId"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  try {
    await requireMember(supabase, parsed.data.groupId);
  } catch (e) {
    return noAccess(e);
  }

  // RLS allows only the author or an admin; a no-op delete means neither.
  const { data, error } = await supabase
    .from("posts")
    .delete()
    .eq("id", parsed.data.postId)
    .eq("group_id", parsed.data.groupId)
    .select("id");
  if (error || !data?.length) return fail("We couldn't delete that post.");

  revalidatePath(`/g/${parsed.data.groupId}`);
  return { ok: true, message: "Post deleted." };
}

export async function addComment(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = AddCommentInput.safeParse({
    groupId: str(formData, "groupId"),
    postId: str(formData, "postId"),
    parentId: str(formData, "parentId"),
    body: str(formData, "body"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const input = parsed.data;

  const supabase = await createClient();
  try {
    await requireMember(supabase, input.groupId);
  } catch (e) {
    return noAccess(e);
  }

  const { error } = await supabase.from("comments").insert({
    group_id: input.groupId,
    post_id: input.postId,
    parent_id: input.parentId,
    body: input.body,
  });
  if (error) return fail("We couldn't add your comment. Try again.");

  revalidatePath(`/g/${input.groupId}`);
  return { ok: true, message: "Comment added." };
}

export async function toggleReaction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = ToggleReactionInput.safeParse({
    groupId: str(formData, "groupId"),
    postId: str(formData, "postId"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { groupId, postId } = parsed.data;

  const supabase = await createClient();
  let userId: string;
  try {
    ({ id: userId } = await requireMember(supabase, groupId));
  } catch (e) {
    return noAccess(e);
  }

  const { data: removed, error: delError } = await supabase
    .from("reactions")
    .delete()
    .eq("post_id", postId)
    .eq("user_id", userId)
    .eq("emoji", LOVE)
    .select("id");
  if (delError) return fail("That didn't work. Try again.");

  if (!removed?.length) {
    const { error } = await supabase
      .from("reactions")
      .insert({ group_id: groupId, post_id: postId, emoji: LOVE });
    if (error && error.code !== "23505")
      return fail("That didn't work. Try again.");
  }

  revalidatePath(`/g/${groupId}`);
  return { ok: true };
}
