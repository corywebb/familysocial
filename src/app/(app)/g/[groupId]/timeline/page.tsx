import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  Card,
  PageColumn,
  PageSkeleton,
  PageTitle,
  SectionTitle,
} from "@/components/page";
import { buttonVariants } from "@/components/ui/button";
import { getGroup, getMyProfile } from "@/features/groups/queries";
import { listMonth, listTimelineStamps } from "@/features/search/queries";
import {
  bucketTimeline,
  MONTH_NAMES,
  postHref,
  TimelineMonth,
} from "@/features/search/schema";
import { requireUserOrRedirect } from "@/lib/auth";
import { formatDate, formatEventTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Look back" };

export default function TimelinePage(
  props: PageProps<"/g/[groupId]/timeline">,
) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Timeline {...props} />
    </Suspense>
  );
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

async function Timeline({
  params,
  searchParams,
}: PageProps<"/g/[groupId]/timeline">) {
  const [{ groupId }, raw] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(
    supabase,
    `/g/${groupId}/timeline`,
  );
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();
  const me = await getMyProfile(supabase, userId);
  const tz = me?.timezone ?? "UTC";
  const base = `/g/${group.id}/timeline`;

  const picked = TimelineMonth.safeParse(raw);
  if (picked.success) {
    const { year, month } = picked.data;
    const m = await listMonth(supabase, group.id, year, month, tz);
    const empty = !m.posts.length && !m.events.length && !m.albums.length;
    return (
      <PageColumn>
        <Link
          href={base}
          className={buttonVariants({
            variant: "ghost",
            size: "lg",
            className: "self-start",
          })}
        >
          All years
        </Link>
        <PageTitle>
          {MONTH_NAMES[month - 1]} {year}
        </PageTitle>
        {empty && (
          <p className="text-muted-foreground">Nothing from this month.</p>
        )}
        {m.events.length > 0 && (
          <section aria-labelledby="m-events" className="flex flex-col gap-3">
            <SectionTitle id="m-events">Events</SectionTitle>
            <ul className="flex flex-col gap-3">
              {m.events.map((e) => (
                <li key={e.id}>
                  <Link
                    href={`/g/${group.id}/events/${e.id}`}
                    className="flex min-h-11 flex-col gap-1 rounded-lg border-l-4 border-evergreen bg-card p-4 shadow-card"
                  >
                    <span className="font-semibold break-words">{e.title}</span>
                    <span className="text-[15px] text-muted-foreground">
                      {formatEventTime(e.startsAt, tz, e.allDay)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {m.albums.length > 0 && (
          <section aria-labelledby="m-albums" className="flex flex-col gap-3">
            <SectionTitle id="m-albums">Albums</SectionTitle>
            <ul className="flex flex-col gap-3">
              {m.albums.map((a) => (
                <li key={a.id}>
                  <Link
                    href={`/g/${group.id}/albums/${a.id}`}
                    className="flex min-h-11 flex-col gap-1 rounded-lg bg-card p-4 shadow-card"
                  >
                    <span className="font-semibold break-words">{a.title}</span>
                    <span className="text-[15px] text-muted-foreground">
                      {formatDate(a.createdAt, tz)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {m.posts.length > 0 && (
          <section aria-labelledby="m-posts" className="flex flex-col gap-3">
            <SectionTitle id="m-posts">Posts</SectionTitle>
            <ul className="flex flex-col gap-3">
              {m.posts.map((p) => (
                <li key={p.id}>
                  <Link
                    href={postHref(group.id, p.id, p.createdAt)}
                    className="flex min-h-11 flex-col gap-1 rounded-lg bg-card p-4 shadow-card"
                  >
                    <span className="text-[15px] text-muted-foreground">
                      {p.authorName} · {formatDate(p.createdAt, tz)}
                    </span>
                    <span className="line-clamp-3 break-words">{p.body}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </PageColumn>
    );
  }

  const years = bucketTimeline(
    await listTimelineStamps(supabase, group.id),
    tz,
  );
  return (
    <PageColumn>
      <PageTitle>Look back</PageTitle>
      {years.length === 0 ? (
        <Card className="bg-linen shadow-none">
          <p className="text-muted-foreground">
            Nothing to look back on yet. Posts, events and albums will show up
            here by year and month.
          </p>
        </Card>
      ) : (
        years.map((y) => (
          <section
            key={y.year}
            aria-labelledby={`y-${y.year}`}
            className="flex flex-col gap-3"
          >
            <SectionTitle id={`y-${y.year}`}>{y.year}</SectionTitle>
            <ul className="flex flex-col gap-2">
              {y.months.map((m) => (
                <li key={m.month}>
                  <Link
                    href={`${base}?year=${y.year}&month=${m.month}`}
                    className="flex min-h-11 flex-col rounded-lg bg-card p-3 shadow-card"
                  >
                    <span className="font-semibold">
                      {MONTH_NAMES[m.month - 1]}
                    </span>
                    <span className="text-[15px] text-muted-foreground">
                      {[
                        m.posts && plural(m.posts, "post"),
                        m.events && plural(m.events, "event"),
                        m.albums && plural(m.albums, "album"),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </PageColumn>
  );
}
