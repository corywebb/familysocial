import type Stripe from "stripe";

import { handleStripeEvent } from "@/features/billing/webhook";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Stripe webhook. Verifies the signature on the raw body, then syncs the
 * group's subscription and plan with the service-role client (an allowed use,
 * CLAUDE.md rule 4). Responses never echo the payload.
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !process.env.STRIPE_SECRET_KEY) {
    return Response.json({ error: "Billing not configured" }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  const stripe = getStripe();
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret);
  } catch {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    const result = await handleStripeEvent(event, {
      admin: createAdminClient(),
      stripe,
    });
    return Response.json({ received: true, result });
  } catch {
    console.error("stripe webhook failed", { id: event.id, type: event.type });
    // 500 makes Stripe retry; the handler is idempotent.
    return Response.json({ error: "Failed" }, { status: 500 });
  }
}
