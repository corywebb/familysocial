"use client";

import { useActionState } from "react";

import { FormError, FormSuccess, SubmitButton } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { createEvent, updateEvent } from "../actions";

type Defaults = {
  eventId: string;
  title: string;
  description: string;
  location: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
};

const textareaClass =
  "min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-[17px]";

export function EventForm({
  groupId,
  timeZone,
  event,
}: {
  groupId: string;
  timeZone: string;
  event?: Defaults;
}) {
  const [state, action] = useActionState(
    event ? updateEvent : createEvent,
    null,
  );
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="groupId" value={groupId} />
      {event && <input type="hidden" name="eventId" value={event.eventId} />}
      <div className="flex flex-col gap-2">
        <Label htmlFor="event-title">What is it?</Label>
        <Input
          id="event-title"
          name="title"
          required
          maxLength={200}
          placeholder="Soccer game"
          defaultValue={event?.title}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="event-starts">Starts</Label>
        <Input
          id="event-starts"
          name="startsAt"
          type="datetime-local"
          required
          defaultValue={event?.startsAt}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="event-ends">Ends (optional)</Label>
        <Input
          id="event-ends"
          name="endsAt"
          type="datetime-local"
          defaultValue={event?.endsAt}
        />
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          name="allDay"
          defaultChecked={event?.allDay}
          className="size-6"
        />
        <span>All day</span>
      </label>
      <p className="text-[15px] text-muted-foreground">
        Times are in your time zone ({timeZone}).
      </p>
      <div className="flex flex-col gap-2">
        <Label htmlFor="event-location">Where (optional)</Label>
        <Input
          id="event-location"
          name="location"
          maxLength={500}
          defaultValue={event?.location}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="event-description">Details (optional)</Label>
        <textarea
          id="event-description"
          name="description"
          maxLength={10000}
          className={textareaClass}
          defaultValue={event?.description}
        />
      </div>
      <FormError message={state?.ok === false ? state.error : undefined} />
      <FormSuccess message={state?.ok ? state.message : undefined} />
      <SubmitButton size="lg">
        {event ? "Save event" : "Add event"}
      </SubmitButton>
    </form>
  );
}
