// Plan limits. PLACEHOLDER VALUES until the pricing questions in
// docs/product-brief.md ("free-tier limits · paid prices and storage tiers")
// are settled. The database defaults on `groups` mirror the free plan; billing
// (M8) writes the values below through the Stripe webhook (service role).
//
// Member cap: the free plan has a placeholder soft cap (`memberLimit`) that the
// UI uses to show the owner an upgrade prompt. It is NOT written to
// `groups.member_limit` (`enforceFreeMemberLimit = false`), because
// `accept_invite` hard-blocks joins with `group_full` once a limit is set, and
// we don't want a family to be unable to add grandma while the number is still
// a guess. Flip the flag once the free cap is decided; existing members are
// never removed either way.
export const plans = {
  free: {
    memberLimit: 25 as number | null, // PLACEHOLDER soft cap (see above)
    storageLimitBytes: 5 * 1024 ** 3, // PLACEHOLDER 5 GB, matches the DB default
  },
  paid: {
    memberLimit: null as number | null, // unlimited
    storageLimitBytes: 200 * 1024 ** 3, // PLACEHOLDER 200 GB
  },
} as const;

export type PlanId = keyof typeof plans;

/** When false, the free member cap is advisory only (no DB lockout). */
export const enforceFreeMemberLimit = false;

export function isPlanId(value: unknown): value is PlanId {
  return value === "free" || value === "paid";
}

/** The values the webhook writes to `groups` for a plan. */
export function groupLimitsFor(plan: PlanId) {
  const limits = plans[plan];
  const memberLimit =
    plan === "free" && !enforceFreeMemberLimit ? null : limits.memberLimit;
  return {
    plan,
    storage_limit_bytes: limits.storageLimitBytes,
    member_limit: memberLimit,
  };
}

/**
 * Stripe subscription status → plan. `past_due` keeps paid limits while Stripe
 * retries the card, so a family isn't cut off over one failed payment.
 */
export function planForSubscriptionStatus(
  status: string | null | undefined,
): PlanId {
  return status === "active" || status === "trialing" || status === "past_due"
    ? "paid"
    : "free";
}

/** Share of storage at which the owner starts seeing an upgrade prompt. */
export const NEAR_FULL_RATIO = 0.9;

export function storageState(bytesUsed: number, limitBytes: number) {
  const used = Math.max(0, bytesUsed);
  const ratio = limitBytes > 0 ? used / limitBytes : 1;
  return {
    bytesUsed: used,
    limitBytes,
    percent: Math.min(100, Math.round(ratio * 100)),
    full: used >= limitBytes,
    nearFull: ratio >= NEAR_FULL_RATIO,
  };
}

/** True if adding `incomingBytes` stays within the limit. Content is never deleted. */
export function canStore(
  bytesUsed: number,
  limitBytes: number,
  incomingBytes = 0,
) {
  return bytesUsed + Math.max(0, incomingBytes) <= limitBytes;
}

/** Soft member cap for the plan (advisory on free), or null if unlimited. */
export function memberState(memberCount: number, plan: PlanId) {
  const limit = plans[plan].memberLimit;
  return {
    memberCount,
    limit,
    atLimit: limit !== null && memberCount >= limit,
  };
}

export function formatBytes(bytes: number) {
  const units = ["bytes", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  const rounded =
    i === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded} ${units[i]}`;
}
