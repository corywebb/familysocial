// Plan limits. Values are placeholders until the pricing questions in
// docs/product-brief.md are settled. The database defaults on `groups`
// mirror the free plan; billing (M8) writes paid values via the webhook.
export const plans = {
  free: {
    memberLimit: null as number | null, // not enforced until M8
    storageLimitBytes: 5 * 1024 ** 3,
  },
  paid: {
    memberLimit: null as number | null,
    storageLimitBytes: 200 * 1024 ** 3,
  },
} as const;

export type PlanId = keyof typeof plans;
