import { z } from "zod";

export const BillingGroupInput = z.object({
  groupId: z.uuid({ message: "That group link isn't right." }),
});

/** Stripe metadata / client_reference_id must be a group uuid. */
export const StripeGroupId = z.uuid();
