import "server-only";

import type { Role } from "@/lib/auth";
import { isPlanId, memberState, storageState, type PlanId } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

import { StripeGroupId } from "./schema";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Plan, storage and member usage for a group (per-request client; RLS applies). */
async function loadUsage(supabase: ServerClient, groupId: string) {
  const [{ data: group }, { data: role }, { data: usage }, { count }] =
    await Promise.all([
      supabase
        .from("groups")
        .select("id, plan, storage_limit_bytes")
        .eq("id", groupId)
        .maybeSingle(),
      supabase.rpc("group_role", { gid: groupId }),
      supabase
        .from("group_storage_usage")
        .select("bytes_used")
        .eq("group_id", groupId)
        .maybeSingle(),
      supabase
        .from("group_members")
        .select("user_id", { count: "exact", head: true })
        .eq("group_id", groupId),
    ]);
  if (!group || !role) return null;
  const plan: PlanId = isPlanId(group.plan) ? group.plan : "free";
  return {
    role: role as Role,
    plan,
    storage: storageState(
      Number(usage?.bytes_used ?? 0),
      group.storage_limit_bytes,
    ),
    members: memberState(count ?? 0, plan),
  };
}

/** Owner-only billing overview for group settings, or null for anyone else. */
export async function getBillingOverview(
  supabase: ServerClient,
  groupId: string,
) {
  if (!StripeGroupId.safeParse(groupId).success) return null;
  const usage = await loadUsage(supabase, groupId);
  if (!usage || usage.role !== "owner") return null;
  // RLS: only the owner can read this row.
  const { data: subscription } = await supabase
    .from("group_subscriptions")
    .select("status, current_period_end, stripe_customer_id")
    .eq("group_id", groupId)
    .maybeSingle();
  return {
    ...usage,
    subscription: subscription
      ? {
          status: subscription.status,
          currentPeriodEnd: subscription.current_period_end,
          hasCustomer: Boolean(subscription.stripe_customer_id),
        }
      : null,
  };
}

export type StorageStatus = {
  bytesUsed: number;
  limitBytes: number;
  percent: number;
  full: boolean;
  nearFull: boolean;
  /** Only the owner may upgrade; everyone else sees the "let the owner know" message. */
  canManageBilling: boolean;
  /** Plain-language message to show when `full`, tailored to the viewer. */
  message: string | null;
};

/**
 * For the uploader (M3) and any screen that adds media: is there room?
 * Uploads are blocked past the cap; content is never deleted.
 * Returns null if the caller isn't a member.
 */
export async function storageStatus(
  groupId: string,
  incomingBytes = 0,
): Promise<StorageStatus | null> {
  if (!StripeGroupId.safeParse(groupId).success) return null;
  const supabase = await createClient();
  const usage = await loadUsage(supabase, groupId);
  if (!usage) return null;
  const s = storageState(
    usage.storage.bytesUsed + Math.max(0, incomingBytes),
    usage.storage.limitBytes,
  );
  const full = incomingBytes > 0 ? s.bytesUsed > s.limitBytes : s.full;
  const canManageBilling = usage.role === "owner";
  return {
    ...s,
    full,
    canManageBilling,
    message: full
      ? canManageBilling
        ? "This group has used all its space. Upgrade to keep adding photos and videos. Nothing already shared will be removed."
        : "This group is out of space. Let the group's owner know."
      : null,
  };
}

/**
 * Soft member cap for the invite screen: `full` when the plan's member limit is
 * reached. On the free plan this is advisory (see src/lib/plans.ts); the
 * database only blocks joins when `groups.member_limit` is set.
 */
export async function memberCapStatus(
  supabase: ServerClient,
  groupId: string,
  memberCount: number,
) {
  const [{ data: group }, { data: role }] = await Promise.all([
    supabase.from("groups").select("plan").eq("id", groupId).maybeSingle(),
    supabase.rpc("group_role", { gid: groupId }),
  ]);
  if (!group || !role) return null;
  const plan: PlanId = isPlanId(group.plan) ? group.plan : "free";
  return {
    full: memberState(memberCount, plan).atLimit,
    canManageBilling: role === "owner",
    message: null,
  };
}
