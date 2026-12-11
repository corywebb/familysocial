import "server-only";

import type { createClient } from "@/lib/supabase/server";

import { RsvpStatus } from "./schema";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

const EVENT_COLUMNS =
  "id, group_id, created_by, title, description, location, starts_at, ends_at, all_day, timezone";

type EventRow = {
  id: string;
  title: string;
  location: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
};

const toListItem = (e: EventRow) => ({
  id: e.id,
  title: e.title,
  location: e.location,
  startsAt: e.starts_at,
  endsAt: e.ends_at,
  allDay: e.all_day,
});

/** A group's events split into upcoming (soonest first) and past (latest first). RLS limits rows. */
export async function listEvents(
  supabase: ServerClient,
  groupId: string,
  now: Date,
) {
  const { data, error } = await supabase
    .from("events")
    .select("id, title, location, starts_at, ends_at, all_day")
    .eq("group_id", groupId)
    .order("starts_at", { ascending: true })
    .limit(500);
  if (error) throw error;

  const nowMs = now.getTime();
  const upcoming: ReturnType<typeof toListItem>[] = [];
  const past: ReturnType<typeof toListItem>[] = [];
  for (const e of data) {
    const end = new Date(e.ends_at ?? e.starts_at).getTime();
    // An event with no end time counts as upcoming for the rest of its start day-ish (6h).
    const stillOn = e.ends_at ? end >= nowMs : end + 6 * 3600_000 >= nowMs;
    (stillOn ? upcoming : past).push(toListItem(e));
  }
  past.reverse();
  return { upcoming, past };
}

/** Event detail with RSVPs grouped by status, the caller's RSVP and the album id. */
export async function getEvent(
  supabase: ServerClient,
  groupId: string,
  eventId: string,
  userId: string,
) {
  const [{ data: event }, { data: rsvps }, { data: album }] = await Promise.all(
    [
      supabase
        .from("events")
        .select(EVENT_COLUMNS)
        .eq("group_id", groupId)
        .eq("id", eventId)
        .maybeSingle(),
      supabase
        .from("event_rsvps")
        .select("user_id, status, profiles(display_name)")
        .eq("group_id", groupId)
        .eq("event_id", eventId),
      supabase
        .from("albums")
        .select("id")
        .eq("group_id", groupId)
        .eq("event_id", eventId)
        .maybeSingle(),
    ],
  );
  if (!event) return null;

  const byStatus: Record<RsvpStatus, { userId: string; name: string }[]> = {
    going: [],
    maybe: [],
    no: [],
  };
  let myRsvp: RsvpStatus | null = null;
  for (const r of rsvps ?? []) {
    const status = RsvpStatus.safeParse(r.status);
    if (!status.success) continue;
    byStatus[status.data].push({
      userId: r.user_id,
      name: r.profiles?.display_name ?? "New member",
    });
    if (r.user_id === userId) myRsvp = status.data;
  }
  for (const list of Object.values(byStatus))
    list.sort((a, b) => a.name.localeCompare(b.name));

  return {
    id: event.id,
    groupId: event.group_id,
    createdBy: event.created_by,
    title: event.title,
    description: event.description,
    location: event.location,
    startsAt: event.starts_at,
    endsAt: event.ends_at,
    allDay: event.all_day,
    rsvps: byStatus,
    myRsvp,
    albumId: album?.id ?? null,
  };
}
