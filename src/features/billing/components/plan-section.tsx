import { ConfirmAction } from "@/components/confirm-action";
import { SectionTitle } from "@/components/page";
import { formatDate } from "@/lib/dates";
import { isBillingConfigured } from "@/lib/stripe";

import { openPortalForm, startCheckoutForm } from "../actions";
import type { getBillingOverview } from "../queries";
import { StorageMeter } from "./storage-meter";

type Overview = NonNullable<Awaited<ReturnType<typeof getBillingOverview>>>;

/** Owner-only "Plan and storage" section for group settings. */
export function PlanSection({
  groupId,
  overview,
  timezone,
  notice,
}: {
  groupId: string;
  overview: Overview;
  timezone: string;
  notice?: "success" | "cancelled";
}) {
  const { plan, storage, members, subscription } = overview;
  const configured = isBillingConfigured();

  return (
    <section aria-labelledby="plan" className="flex flex-col gap-3">
      <SectionTitle id="plan">Plan and storage</SectionTitle>
      {notice === "success" && (
        <p role="status" className="rounded-md bg-linen p-3">
          Thanks. Your upgrade can take a minute to show here.
        </p>
      )}
      <p>
        {plan === "paid" ? "Paid plan" : "Free plan"}
        {subscription?.status === "past_due" &&
          ". Your last payment didn't go through. Update your card in billing."}
        {plan === "paid" &&
          subscription?.currentPeriodEnd &&
          subscription.status !== "past_due" &&
          `. Renews ${formatDate(subscription.currentPeriodEnd, timezone)}.`}
      </p>
      <StorageMeter {...storage} />
      {members.limit !== null && (
        <p className="text-muted-foreground">
          {members.memberCount} of {members.limit} members on the free plan.
        </p>
      )}
      {plan === "free" && (storage.nearFull || members.atLimit) && (
        <p>
          {storage.full
            ? "This group has used all its space. Upgrade to keep adding photos and videos. Nothing already shared will be removed."
            : storage.nearFull
              ? "This group is almost out of space."
              : "This group has reached the free plan's member limit."}
        </p>
      )}
      {!configured ? (
        <p className="text-muted-foreground">Billing isn&apos;t set up yet.</p>
      ) : plan === "free" ? (
        <ConfirmAction
          action={startCheckoutForm}
          fields={{ groupId }}
          label="Upgrade"
          variant="default"
          size="lg"
        />
      ) : null}
      {configured && subscription?.hasCustomer && (
        <ConfirmAction
          action={openPortalForm}
          fields={{ groupId }}
          label="Manage billing"
          size="lg"
        />
      )}
    </section>
  );
}
