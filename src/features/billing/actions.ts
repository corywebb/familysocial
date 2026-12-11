"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { fail, type ActionState } from "@/lib/action-state";
import { AccessError, requireMember } from "@/lib/auth";
import { getStripe, isBillingConfigured } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";

import { BillingGroupInput } from "./schema";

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

/** Signed in and the group's owner, or throws. Members never reach billing. */
async function requireOwner(groupId: string) {
  const supabase = await createClient();
  const member = await requireMember(supabase, groupId);
  if (member.role !== "owner") throw new AccessError();
  return { supabase, member };
}

/** The owner's existing Stripe customer for this group (RLS: owner-only row). */
async function existingCustomer(
  supabase: Awaited<ReturnType<typeof createClient>>,
  groupId: string,
) {
  const { data } = await supabase
    .from("group_subscriptions")
    .select("stripe_customer_id")
    .eq("group_id", groupId)
    .maybeSingle();
  return data?.stripe_customer_id ?? null;
}

const notSetUp = "Billing isn't set up yet.";
const failed = "We couldn't open billing. Try again in a minute.";

/** Starts Stripe Checkout (subscription) for a group. Owner only. */
export async function startCheckout(groupId: string): Promise<ActionState> {
  const parsed = BillingGroupInput.safeParse({ groupId });
  if (!parsed.success) return fail("That group link isn't right.");
  if (!isBillingConfigured()) return fail(notSetUp);

  let url: string | null = null;
  try {
    const { supabase, member } = await requireOwner(parsed.data.groupId);
    const gid = parsed.data.groupId;
    const origin = await appOrigin();
    const customer = await existingCustomer(supabase, gid);
    const session = await getStripe().checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: process.env.STRIPE_PRICE_ID!, quantity: 1 }],
      client_reference_id: gid,
      metadata: { groupId: gid, ownerId: member.id },
      subscription_data: { metadata: { groupId: gid } },
      ...(customer ? { customer } : {}),
      success_url: `${origin}/g/${gid}/settings?billing=success`,
      cancel_url: `${origin}/g/${gid}/settings?billing=cancelled`,
    });
    url = session.url;
  } catch (e) {
    return e instanceof AccessError ? fail(e.message) : fail(failed);
  }
  if (!url) return fail(failed);
  redirect(url);
}

/** Opens the Stripe Customer Portal for changes and cancellation. Owner only. */
export async function openPortal(groupId: string): Promise<ActionState> {
  const parsed = BillingGroupInput.safeParse({ groupId });
  if (!parsed.success) return fail("That group link isn't right.");
  if (!isBillingConfigured()) return fail(notSetUp);

  let url: string | null = null;
  try {
    const { supabase } = await requireOwner(parsed.data.groupId);
    const customer = await existingCustomer(supabase, parsed.data.groupId);
    if (!customer) return fail("This group doesn't have a subscription yet.");
    const origin = await appOrigin();
    const session = await getStripe().billingPortal.sessions.create({
      customer,
      return_url: `${origin}/g/${parsed.data.groupId}/settings`,
    });
    url = session.url;
  } catch (e) {
    return e instanceof AccessError ? fail(e.message) : fail(failed);
  }
  redirect(url);
}

/** Form wrappers for `useActionState` (ConfirmAction). */
export async function startCheckoutForm(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return startCheckout(String(formData.get("groupId") ?? ""));
}

export async function openPortalForm(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return openPortal(String(formData.get("groupId") ?? ""));
}
