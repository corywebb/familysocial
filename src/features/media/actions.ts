"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { fail, firstIssue, type ActionState } from "@/lib/action-state";
import { AccessError, requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { signOriginalDownload } from "./queries";

import {
  checkQuota,
  CompleteUploadInput,
  CreateAlbumInput,
  kindOf,
  RequestUploadsInput,
  safeFileName,
} from "./schema";

export type UploadTicket = {
  mediaId: string;
  index: number;
  path: string;
  signedUrl: string;
  token: string;
};

export type RequestUploadsResult =
  | { ok: true; uploads: UploadTicket[] }
  | {
      ok: false;
      reason: "storage_full" | "invalid" | "no_access" | "error";
      error: string;
      isOwner?: boolean;
    };

/**
 * Reserve media rows and signed upload URLs. Each row starts 'uploading' with
 * the declared size so in-flight uploads count against the quota;
 * completeUpload replaces it with the stored object's real size.
 */
export async function requestUploads(
  input: RequestUploadsInput,
): Promise<RequestUploadsResult> {
  const parsed = RequestUploadsInput.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: "invalid", error: firstIssue(parsed.error) };
  const { groupId, albumId, postId, files } = parsed.data;

  const supabase = await createClient();
  let member;
  try {
    member = await requireMember(supabase, groupId);
  } catch (e) {
    return {
      ok: false,
      reason: "no_access",
      error: e instanceof AccessError ? e.message : "Please sign in again.",
    };
  }

  const [{ data: group }, { data: usage }, album, post] = await Promise.all([
    supabase
      .from("groups")
      .select("storage_limit_bytes")
      .eq("id", groupId)
      .maybeSingle(),
    supabase
      .from("group_storage_usage")
      .select("bytes_used")
      .eq("group_id", groupId)
      .maybeSingle(),
    albumId
      ? supabase
          .from("albums")
          .select("id")
          .eq("group_id", groupId)
          .eq("id", albumId)
          .maybeSingle()
      : null,
    postId
      ? supabase
          .from("posts")
          .select("id")
          .eq("group_id", groupId)
          .eq("id", postId)
          .maybeSingle()
      : null,
  ]);
  if (!group)
    return {
      ok: false,
      reason: "no_access",
      error: "We couldn't find that group.",
    };
  if ((albumId && !album?.data) || (postId && !post?.data))
    return {
      ok: false,
      reason: "invalid",
      error: "We couldn't find that album.",
    };

  const incoming = files.reduce((n, f) => n + f.size, 0);
  if (!checkQuota(usage?.bytes_used ?? 0, group.storage_limit_bytes, incoming))
    return {
      ok: false,
      reason: "storage_full",
      isOwner: member.role === "owner",
      error:
        member.role === "owner"
          ? "Your group is out of storage. Upgrade to keep adding photos and videos."
          : "This group is out of storage. Let the group owner know.",
    };

  // media.id isn't client-writable, so the folder is a fresh uuid per object.
  const rows = files.map((f) => ({
    group_id: groupId,
    album_id: albumId,
    post_id: postId,
    kind: kindOf(f.type)!,
    storage_path: `${groupId}/${crypto.randomUUID()}/${safeFileName(f.name)}`,
    bytes: f.size,
    taken_at: f.takenAt,
  }));
  const { data: inserted, error } = await supabase
    .from("media")
    .insert(rows)
    .select("id, storage_path");
  if (error || !inserted)
    return {
      ok: false,
      reason: "error",
      error: "We couldn't start the upload. Try again.",
    };
  const idByPath = new Map(inserted.map((r) => [r.storage_path, r.id]));

  const uploads: UploadTicket[] = [];
  for (const [index, row] of rows.entries()) {
    // TODO(mux): videos get a Mux direct upload here once src/lib/mux.ts is wired.
    const { data, error: signError } = await supabase.storage
      .from("media")
      .createSignedUploadUrl(row.storage_path);
    const mediaId = idByPath.get(row.storage_path);
    if (signError || !data || !mediaId) {
      await supabase
        .from("media")
        .delete()
        .in("id", [...idByPath.values()]);
      return {
        ok: false,
        reason: "error",
        error: "We couldn't start the upload. Try again.",
      };
    }
    uploads.push({
      mediaId,
      index,
      path: row.storage_path,
      signedUrl: data.signedUrl,
      token: data.token,
    });
  }
  return { ok: true, uploads };
}

/** Mark an upload finished. The RPC reads status and size from the stored object. */
export async function completeUpload(input: {
  groupId: string;
  mediaId: string;
}): Promise<{ ok: boolean; error?: string }> {
  const parsed = CompleteUploadInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createClient();
  try {
    await requireMember(supabase, parsed.data.groupId);
  } catch {
    return { ok: false, error: "Please sign in again." };
  }
  const { error } = await supabase.rpc("complete_media_upload", {
    p_media_id: parsed.data.mediaId,
  });
  if (error)
    return { ok: false, error: "We couldn't finish that upload. Try again." };
  revalidatePath(`/g/${parsed.data.groupId}/albums`, "layout");
  return { ok: true };
}

export async function createAlbum(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = CreateAlbumInput.safeParse({
    groupId: formData.get("groupId"),
    title: formData.get("title"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const supabase = await createClient();
  try {
    await requireMember(supabase, parsed.data.groupId);
  } catch (e) {
    return fail(e instanceof AccessError ? e.message : "Please sign in again.");
  }
  const { data, error } = await supabase
    .from("albums")
    .insert({ group_id: parsed.data.groupId, title: parsed.data.title })
    .select("id")
    .single();
  if (error) return fail("We couldn't make the album. Try again.");
  revalidatePath(`/g/${parsed.data.groupId}/albums`);
  redirect(`/g/${parsed.data.groupId}/albums/${data.id}`);
}

/** Short-lived signed URL to download the original file. */
export async function getOriginalUrl(input: {
  groupId: string;
  mediaId: string;
}): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const parsed = CompleteUploadInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const supabase = await createClient();
  try {
    await requireMember(supabase, parsed.data.groupId);
  } catch {
    return { ok: false, error: "Please sign in again." };
  }
  const url = await signOriginalDownload(
    supabase,
    parsed.data.groupId,
    parsed.data.mediaId,
  );
  return url
    ? { ok: true, url }
    : { ok: false, error: "We couldn't find that file." };
}
