import "server-only";

import type Stripe from "stripe";

import { groupLimitsFor, planForSubscriptionStatus } from "@/lib/plans";
import type { createAdminClient } from "@/lib/supabase/admin";

import { StripeGroupId } from "./schema";

type AdminClient = ReturnType<typeof createAdminClient>;
type StripeClient = Pick<Stripe, "subscriptions">;

export const HANDLED_EVENTS = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
]);

const idOf = (v: string | { id: string } | null | undefined) =>
  typeof v === "string" ? v : (v?.id ?? null);

/**
 * Applies one verified Stripe event to the database. Idempotent: it always
 * re-reads the subscription from Stripe and writes its current state, so
 * retries and out-of-order deliveries converge on the same row.
 * Returns what it did (for logs and tests); never returns event content.
 */
export async function handleStripeEvent(
  event: Stripe.Event,
  deps: { admin: AdminClient; stripe: StripeClient },
): Promise<"ignored" | "synced" | "skipped"> {
  if (!HANDLED_EVENTS.has(event.type)) return "ignored";

  let subscriptionId: string | null = null;
  let groupHint: string | null = null;

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.mode !== "subscription") return "ignored";
    subscriptionId = idOf(session.subscription);
    groupHint =
      session.client_reference_id ?? session.metadata?.groupId ?? null;
  } else {
    const sub = event.data.object as Stripe.Subscription;
    subscriptionId = sub.id;
    groupHint = sub.metadata?.groupId ?? null;
  }
  if (!subscriptionId) return "skipped";

  const sub = await deps.stripe.subscriptions.retrieve(subscriptionId);
  return syncSubscription(deps.admin, sub, groupHint);
}

export async function syncSubscription(
  admin: AdminClient,
  sub: Stripe.Subscription,
  groupHint: string | null,
): Promise<"synced" | "skipped"> {
  let groupId: string | null = groupHint ?? sub.metadata?.groupId ?? null;
  if (!groupId) {
    const { data } = await admin
      .from("group_subscriptions")
      .select("group_id")
      .eq("stripe_subscription_id", sub.id)
      .maybeSingle();
    groupId = data?.group_id ?? null;
  }
  if (!StripeGroupId.safeParse(groupId).success) return "skipped";
  const gid = groupId as string;

  // A late event for an older, ended subscription must not downgrade a group
  // that has since started a new one.
  const plan = planForSubscriptionStatus(sub.status);
  const { data: existing, error: readError } = await admin
    .from("group_subscriptions")
    .select("stripe_subscription_id")
    .eq("group_id", gid)
    .maybeSingle();
  if (readError) throw new Error("Could not read group_subscriptions");
  if (
    existing?.stripe_subscription_id &&
    existing.stripe_subscription_id !== sub.id &&
    plan === "free"
  ) {
    return "skipped";
  }

  const item = sub.items?.data?.[0];
  const periodEnd = item?.current_period_end;

  const { error: upsertError } = await admin.from("group_subscriptions").upsert(
    {
      group_id: gid,
      stripe_customer_id: idOf(sub.customer),
      stripe_subscription_id: sub.id,
      price_id: item?.price?.id ?? null,
      status: sub.status,
      current_period_end: periodEnd
        ? new Date(periodEnd * 1000).toISOString()
        : null,
    },
    { onConflict: "group_id" },
  );
  if (upsertError) throw new Error("Could not write group_subscriptions");

  // Downgrading never deletes content; uploads past the cap are blocked instead.
  const { error: groupError } = await admin
    .from("groups")
    .update(groupLimitsFor(plan))
    .eq("id", gid);
  if (groupError) throw new Error("Could not update group plan");

  return "synced";
}
