"use server";

import { revalidatePath } from "next/cache";

import { fail, firstIssue, type ActionState } from "@/lib/action-state";
import { AccessError, requireMember, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { GroupNotifySettingsInput, PushSubscriptionInput } from "./schema";

export async function markAllRead(): Promise<void> {
  const supabase = await createClient();
  const { id } = await requireUser(supabase);
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", id)
    .is("read_at", null);
  revalidatePath("/", "layout");
}

export async function updateGroupNotifySettings(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = GroupNotifySettingsInput.safeParse({
    groupId: formData.get("groupId") ?? undefined,
    notifyLevel: formData.get("notifyLevel") ?? undefined,
    digest: formData.get("digest") ?? undefined,
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { groupId, notifyLevel, digest } = parsed.data;

  const supabase = await createClient();
  let userId: string;
  try {
    ({ id: userId } = await requireMember(supabase, groupId));
  } catch (e) {
    return fail(
      e instanceof AccessError ? e.message : "Something went wrong. Try again.",
    );
  }

  const { data, error } = await supabase
    .from("group_members")
    .update({ notify_level: notifyLevel, digest })
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .select("group_id");
  if (error || !data?.length) return fail("We couldn't save that. Try again.");

  revalidatePath("/settings");
  return { ok: true, message: "Saved." };
}

/** Save this device's push subscription for the signed-in user. */
export async function savePushSubscription(
  input: unknown,
): Promise<ActionState> {
  const parsed = PushSubscriptionInput.safeParse(input);
  if (!parsed.success)
    return fail("This device couldn't be set up for notifications.");
  const supabase = await createClient();
  try {
    await requireUser(supabase);
  } catch (e) {
    return fail(e instanceof AccessError ? e.message : "Something went wrong.");
  }
  const { endpoint, keys } = parsed.data;
  // Same device again: replace the old row (own rows only under RLS).
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
  });
  if (error) return fail("We couldn't turn on notifications. Try again.");
  return { ok: true, message: "Notifications are on for this device." };
}

export async function removePushSubscription(
  endpoint: unknown,
): Promise<ActionState> {
  const parsed = PushSubscriptionInput.shape.endpoint.safeParse(endpoint);
  if (!parsed.success) return fail("Something went wrong.");
  const supabase = await createClient();
  try {
    await requireUser(supabase);
  } catch (e) {
    return fail(e instanceof AccessError ? e.message : "Something went wrong.");
  }
  await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", parsed.data);
  return { ok: true, message: "Notifications are off for this device." };
}
