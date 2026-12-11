import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageColumn, PageSkeleton, SectionTitle } from "@/components/page";
import { buttonVariants } from "@/components/ui/button";
import { listEvents } from "@/features/events/queries";
import { getGroup, getMyProfile } from "@/features/groups/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { formatEventTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Events" };

export default function EventsPage(props: PageProps<"/g/[groupId]/events">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Events {...props} />
    </Suspense>
  );
}

type Item = Awaited<ReturnType<typeof listEvents>>["upcoming"][number];

function EventList({
  groupId,
  events,
  tz,
  muted,
}: {
  groupId: string;
  events: Item[];
  tz: string;
  muted?: boolean;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {events.map((e) => (
        <li key={e.id}>
          <Link
            href={`/g/${groupId}/events/${e.id}`}
            className={
              muted
                ? "flex min-h-11 flex-col gap-1 rounded-lg bg-card p-4 shadow-card"
                : "flex min-h-11 flex-col gap-1 rounded-lg border-l-4 border-evergreen bg-card p-4 shadow-card"
            }
          >
            <span className="font-semibold break-words">{e.title}</span>
            <span className="text-[15px] text-muted-foreground">
              {formatEventTime(e.startsAt, tz, e.allDay)}
              {e.location ? ` · ${e.location}` : ""}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function Events({ params }: PageProps<"/g/[groupId]/events">) {
  const { groupId } = await params;
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(supabase, `/g/${groupId}/events`);
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();

  const [{ upcoming, past }, me] = await Promise.all([
    listEvents(supabase, group.id, new Date()),
    getMyProfile(supabase, userId),
  ]);
  const tz = me?.timezone ?? "UTC";

  return (
    <PageColumn>
      <Link
        href={`/g/${group.id}/events/new`}
        className={buttonVariants({ size: "lg" })}
      >
        Add an event
      </Link>

      {upcoming.length === 0 && past.length === 0 ? (
        <p className="text-muted-foreground">
          No events yet. Add the next game or recital.
        </p>
      ) : (
        <>
          <section aria-labelledby="upcoming" className="flex flex-col gap-3">
            <SectionTitle id="upcoming">Coming up</SectionTitle>
            {upcoming.length ? (
              <EventList groupId={group.id} events={upcoming} tz={tz} />
            ) : (
              <p className="text-muted-foreground">Nothing planned yet.</p>
            )}
          </section>
          {past.length > 0 && (
            <section aria-labelledby="past" className="flex flex-col gap-3">
              <SectionTitle id="past">Past events</SectionTitle>
              <EventList groupId={group.id} events={past} tz={tz} muted />
            </section>
          )}
        </>
      )}
    </PageColumn>
  );
}
