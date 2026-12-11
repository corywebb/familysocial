import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { ConfirmAction } from "@/components/confirm-action";
import {
  Card,
  PageColumn,
  PageSkeleton,
  PageTitle,
  SectionTitle,
} from "@/components/page";
import { buttonVariants } from "@/components/ui/button";
import { deleteEvent } from "@/features/events/actions";
import { EventForm } from "@/features/events/components/event-form";
import { RsvpButtons } from "@/features/events/components/rsvp-buttons";
import { getEvent } from "@/features/events/queries";
import { rsvpLabel } from "@/features/events/schema";
import { getGroup, getMyProfile } from "@/features/groups/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { formatEventTime, isoToZonedLocal } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Event" };

export default function EventPage(
  props: PageProps<"/g/[groupId]/events/[eventId]">,
) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EventDetail {...props} />
    </Suspense>
  );
}

async function EventDetail({
  params,
}: PageProps<"/g/[groupId]/events/[eventId]">) {
  const { groupId, eventId } = await params;
  if (!z.uuid().safeParse(eventId).success) notFound();
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(
    supabase,
    `/g/${groupId}/events/${eventId}`,
  );
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();
  const [event, me] = await Promise.all([
    getEvent(supabase, group.id, eventId, userId),
    getMyProfile(supabase, userId),
  ]);
  if (!event) notFound();
  const tz = me?.timezone ?? "UTC";
  const canEdit = event.createdBy === userId || group.role !== "member";

  return (
    <PageColumn>
      <div className="flex flex-col gap-2 border-l-4 border-evergreen pl-3">
        <PageTitle as="h2">{event.title}</PageTitle>
        <p className="font-semibold text-evergreen">
          {formatEventTime(event.startsAt, tz, event.allDay)}
          {event.endsAt && !event.allDay
            ? ` to ${formatEventTime(event.endsAt, tz)}`
            : ""}
        </p>
        {event.location && (
          <p className="flex items-start gap-2">
            <MapPin className="mt-1 size-5 shrink-0" aria-hidden />
            <span className="break-words">{event.location}</span>
          </p>
        )}
      </div>
      {event.description && (
        <p className="break-words whitespace-pre-line">{event.description}</p>
      )}

      <Card>
        <RsvpButtons
          groupId={group.id}
          eventId={event.id}
          current={event.myRsvp}
        />
      </Card>

      <section aria-labelledby="whos-coming" className="flex flex-col gap-3">
        <SectionTitle id="whos-coming">Who&apos;s coming</SectionTitle>
        {(["going", "maybe", "no"] as const).map((s) => (
          <div key={s}>
            <h3 className="font-semibold">
              {rsvpLabel[s]} ({event.rsvps[s].length})
            </h3>
            {event.rsvps[s].length > 0 ? (
              <p className="text-muted-foreground">
                {event.rsvps[s].map((p) => p.name).join(", ")}
              </p>
            ) : (
              <p className="text-muted-foreground">No one yet.</p>
            )}
          </div>
        ))}
      </section>

      {event.albumId && (
        <Link
          href={`/g/${group.id}/albums/${event.albumId}`}
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          See photos from this event
        </Link>
      )}

      {canEdit && (
        <details className="rounded-md">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
            Edit event
          </summary>
          <div className="mt-3 flex flex-col gap-4">
            <EventForm
              groupId={group.id}
              timeZone={tz}
              event={{
                eventId: event.id,
                title: event.title,
                description: event.description ?? "",
                location: event.location ?? "",
                startsAt: isoToZonedLocal(event.startsAt, tz),
                endsAt: event.endsAt ? isoToZonedLocal(event.endsAt, tz) : "",
                allDay: event.allDay,
              }}
            />
            <ConfirmAction
              action={deleteEvent}
              fields={{ groupId: group.id, eventId: event.id }}
              label="Delete event"
              variant="ghost"
              confirm={{
                message: `Delete ${event.title}? Its RSVPs go too. Photos stay in the group. This can't be undone.`,
                confirmLabel: "Delete event",
              }}
            />
          </div>
        </details>
      )}
    </PageColumn>
  );
}
