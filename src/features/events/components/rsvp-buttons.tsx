"use client";

import { cn } from "cn";
import { useActionState } from "react";

import { FormError } from "@/components/form";

import { setRsvp } from "../actions";
import { rsvpLabel, type RsvpStatus } from "../schema";

const order: RsvpStatus[] = ["going", "maybe", "no"];

export function RsvpButtons({
  groupId,
  eventId,
  current,
}: {
  groupId: string;
  eventId: string;
  current: RsvpStatus | null;
}) {
  const [state, action, pending] = useActionState(setRsvp, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="eventId" value={eventId} />
      <fieldset className="grid grid-cols-3 gap-2" disabled={pending}>
        <legend className="mb-2 font-semibold">Are you going?</legend>
        {order.map((s) => {
          const selected = current === s;
          return (
            <button
              key={s}
              type="submit"
              name="status"
              value={s}
              aria-pressed={selected}
              className={cn(
                "min-h-12 rounded-md border-2 px-2 font-semibold",
                selected
                  ? "border-evergreen bg-evergreen text-on-evergreen"
                  : "border-evergreen/40 bg-card text-evergreen hover:bg-evergreen-soft",
              )}
            >
              {rsvpLabel[s]}
            </button>
          );
        })}
      </fieldset>
      <FormError message={state?.ok === false ? state.error : undefined} />
    </form>
  );
}
