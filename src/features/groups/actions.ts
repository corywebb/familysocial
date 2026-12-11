"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { fail, firstIssue, type ActionState } from "@/lib/action-state";
import {
  AccessError,
  requireAdmin,
  requireMember,
  requireUser,
} from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import {
  ChangeRoleInput,
  CreateGroupInput,
  DeleteGroupInput,
  LeaveGroupInput,
  RemoveMemberInput,
  RenameGroupInput,
} from "./schema";

const noAccess = (e: unknown) =>
  e instanceof AccessError
    ? fail(e.message)
    : fail("Something went wrong. Try again.");

export async function createGroup(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = CreateGroupInput.safeParse({
    name: formData.get("name"),
    type: formData.get("type") ?? undefined,
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  try {
    await requireUser(supabase);
  } catch (e) {
    return noAccess(e);
  }

  // owner_id defaults to auth.uid() in the database; the client never sets it.
  const { data, error } = await supabase
    .from("groups")
    .insert({ name: parsed.data.name, type: parsed.data.type })
    .select("id")
    .single();
  if (error) return fail("We couldn't create the group. Try again.");

  revalidatePath("/home");
  redirect(`/g/${data.id}/members?new=1`);
}

export async function renameGroup(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = RenameGroupInput.safeParse({
    groupId: formData.get("groupId"),
    name: formData.get("name"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  try {
    await requireAdmin(supabase, parsed.data.groupId);
  } catch (e) {
    return noAccess(e);
  }

  const { error } = await supabase
    .from("groups")
    .update({ name: parsed.data.name })
    .eq("id", parsed.data.groupId);
  if (error) return fail("We couldn't rename the group. Try again.");

  revalidatePath(`/g/${parsed.data.groupId}`, "layout");
  revalidatePath("/home");
  return { ok: true, message: "Saved." };
}

export async function deleteGroup(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = DeleteGroupInput.safeParse({
    groupId: formData.get("groupId"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  let member;
  try {
    member = await requireMember(supabase, parsed.data.groupId);
  } catch (e) {
    return noAccess(e);
  }
  if (member.role !== "owner")
    return fail("Only the group's owner can delete it.");

  const { data, error } = await supabase
    .from("groups")
    .delete()
    .eq("id", parsed.data.groupId)
    .select("id");
  if (error || !data?.length)
    return fail("We couldn't delete the group. Try again.");

  revalidatePath("/home");
  redirect("/home");
}

export async function changeRole(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = ChangeRoleInput.safeParse({
    groupId: formData.get("groupId"),
    userId: formData.get("userId"),
    role: formData.get("role"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  try {
    await requireAdmin(supabase, parsed.data.groupId);
  } catch (e) {
    return noAccess(e);
  }

  const { data, error } = await supabase
    .from("group_members")
    .update({ role: parsed.data.role })
    .eq("group_id", parsed.data.groupId)
    .eq("user_id", parsed.data.userId)
    .neq("role", "owner")
    .select("user_id");
  if (error || !data?.length)
    return fail("We couldn't change that. Try again.");

  revalidatePath(`/g/${parsed.data.groupId}`, "layout");
  return { ok: true };
}

export async function removeMember(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = RemoveMemberInput.safeParse({
    groupId: formData.get("groupId"),
    userId: formData.get("userId"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  try {
    await requireAdmin(supabase, parsed.data.groupId);
  } catch (e) {
    return noAccess(e);
  }

  const { data, error } = await supabase
    .from("group_members")
    .delete()
    .eq("group_id", parsed.data.groupId)
    .eq("user_id", parsed.data.userId)
    .select("user_id");
  if (error || !data?.length)
    return fail("We couldn't remove them. Try again.");

  revalidatePath(`/g/${parsed.data.groupId}`, "layout");
  return { ok: true };
}

export async function leaveGroup(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = LeaveGroupInput.safeParse({
    groupId: formData.get("groupId"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  let member;
  try {
    member = await requireMember(supabase, parsed.data.groupId);
  } catch (e) {
    return noAccess(e);
  }
  if (member.role === "owner") {
    return fail(
      "As the owner, you can't leave. You can delete the group in Settings.",
    );
  }

  const { data, error } = await supabase
    .from("group_members")
    .delete()
    .eq("group_id", parsed.data.groupId)
    .eq("user_id", member.id)
    .select("user_id");
  if (error || !data?.length) return fail("We couldn't do that. Try again.");

  revalidatePath("/home");
  redirect("/home");
}
