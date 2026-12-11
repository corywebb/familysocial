import type Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { plans } from "@/lib/plans";

import { handleStripeEvent } from "./webhook";

const GROUP = "11111111-1111-4111-8111-111111111111";

type Row = Record<string, unknown> | null;

/** Minimal chainable fake of the Supabase admin client. */
function fakeAdmin(existing: { byGroup?: Row; bySub?: Row } = {}) {
  const calls = {
    upserts: [] as {
      table: string;
      row: Record<string, unknown>;
      opts: unknown;
    }[],
    updates: [] as {
      table: string;
      values: Record<string, unknown>;
      id: unknown;
    }[],
  };
  const admin = {
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const builder = {
        select: () => builder,
        eq: (col: string, val: unknown) => {
          filters[col] = val;
          return builder;
        },
        maybeSingle: async () => ({
          data:
            "group_id" in filters
              ? (existing.byGroup ?? null)
              : (existing.bySub ?? null),
          error: null,
        }),
        upsert: async (row: Record<string, unknown>, opts: unknown) => {
          calls.upserts.push({ table, row, opts });
          return { error: null };
        },
        update: (values: Record<string, unknown>) => ({
          eq: async (_c: string, id: unknown) => {
            calls.updates.push({ table, values, id });
            return { error: null };
          },
        }),
      };
      return builder;
    },
  };
  return { admin: admin as never, calls };
}

function subscription(over: Partial<Stripe.Subscription> = {}) {
  return {
    id: "sub_1",
    status: "active",
    customer: "cus_1",
    metadata: { groupId: GROUP },
    items: {
      data: [{ current_period_end: 1_800_000_000, price: { id: "price_1" } }],
    },
    ...over,
  } as unknown as Stripe.Subscription;
}

function fakeStripe(sub: Stripe.Subscription) {
  return { subscriptions: { retrieve: vi.fn(async () => sub) } } as never as {
    subscriptions: { retrieve: ReturnType<typeof vi.fn> };
  };
}

const event = (type: string, object: unknown) =>
  ({ id: "evt_1", type, data: { object } }) as unknown as Stripe.Event;

describe("handleStripeEvent", () => {
  let db: ReturnType<typeof fakeAdmin>;
  beforeEach(() => {
    db = fakeAdmin();
  });

  it("checkout.session.completed upgrades the group from client_reference_id", async () => {
    const stripe = fakeStripe(subscription());
    const result = await handleStripeEvent(
      event("checkout.session.completed", {
        mode: "subscription",
        subscription: "sub_1",
        client_reference_id: GROUP,
        metadata: {},
      }),
      { admin: db.admin, stripe: stripe as never },
    );
    expect(result).toBe("synced");
    expect(stripe.subscriptions.retrieve).toHaveBeenCalledWith("sub_1");
    expect(db.calls.upserts).toEqual([
      {
        table: "group_subscriptions",
        row: {
          group_id: GROUP,
          stripe_customer_id: "cus_1",
          stripe_subscription_id: "sub_1",
          price_id: "price_1",
          status: "active",
          current_period_end: new Date(1_800_000_000 * 1000).toISOString(),
        },
        opts: { onConflict: "group_id" },
      },
    ]);
    expect(db.calls.updates).toEqual([
      {
        table: "groups",
        values: {
          plan: "paid",
          storage_limit_bytes: plans.paid.storageLimitBytes,
          member_limit: null,
        },
        id: GROUP,
      },
    ]);
  });

  it("customer.subscription.deleted downgrades to free limits without deleting anything", async () => {
    db = fakeAdmin({ byGroup: { stripe_subscription_id: "sub_1" } });
    const sub = subscription({ status: "canceled" });
    await handleStripeEvent(event("customer.subscription.deleted", sub), {
      admin: db.admin,
      stripe: fakeStripe(sub) as never,
    });
    expect(db.calls.updates[0]?.values).toEqual({
      plan: "free",
      storage_limit_bytes: plans.free.storageLimitBytes,
      member_limit: null,
    });
    expect(db.calls.upserts[0]?.row.status).toBe("canceled");
  });

  it("customer.subscription.updated to past_due keeps paid limits", async () => {
    const sub = subscription({ status: "past_due" });
    await handleStripeEvent(event("customer.subscription.updated", sub), {
      admin: db.admin,
      stripe: fakeStripe(sub) as never,
    });
    expect(db.calls.updates[0]?.values.plan).toBe("paid");
  });

  it("is idempotent: replaying an event writes the same state", async () => {
    const sub = subscription();
    const deps = { admin: db.admin, stripe: fakeStripe(sub) as never };
    await handleStripeEvent(event("customer.subscription.created", sub), deps);
    await handleStripeEvent(event("customer.subscription.created", sub), deps);
    expect(db.calls.upserts[0]).toEqual(db.calls.upserts[1]);
    expect(db.calls.updates[0]).toEqual(db.calls.updates[1]);
  });

  it("finds the group by subscription id when metadata is missing", async () => {
    db = fakeAdmin({ bySub: { group_id: GROUP } });
    const sub = subscription({ metadata: {} });
    expect(
      await handleStripeEvent(event("customer.subscription.updated", sub), {
        admin: db.admin,
        stripe: fakeStripe(sub) as never,
      }),
    ).toBe("synced");
    expect(db.calls.updates[0]?.id).toBe(GROUP);
  });

  it("ignores a late cancel for an older subscription", async () => {
    db = fakeAdmin({ byGroup: { stripe_subscription_id: "sub_new" } });
    const old = subscription({ id: "sub_old", status: "canceled" });
    expect(
      await handleStripeEvent(event("customer.subscription.deleted", old), {
        admin: db.admin,
        stripe: fakeStripe(old) as never,
      }),
    ).toBe("skipped");
    expect(db.calls.updates).toHaveLength(0);
  });

  it("skips events without a valid group id", async () => {
    const sub = subscription({ metadata: { groupId: "not-a-uuid" } });
    expect(
      await handleStripeEvent(event("customer.subscription.updated", sub), {
        admin: db.admin,
        stripe: fakeStripe(sub) as never,
      }),
    ).toBe("skipped");
    expect(db.calls.upserts).toHaveLength(0);
  });

  it("ignores unrelated event types without calling Stripe", async () => {
    const stripe = fakeStripe(subscription());
    expect(
      await handleStripeEvent(event("invoice.paid", {}), {
        admin: db.admin,
        stripe: stripe as never,
      }),
    ).toBe("ignored");
    expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
  });
});
