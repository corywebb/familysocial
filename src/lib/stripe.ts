import "server-only";

import Stripe from "stripe";

let client: Stripe | null = null;

/** True when the secret key and price are set. Billing UI hides itself otherwise. */
export function isBillingConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID);
}

/** Lazy Stripe client, so the app builds and runs without keys. */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  client ??= new Stripe(key, { appInfo: { name: "familysocial" } });
  return client;
}
