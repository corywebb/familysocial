"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { fail, firstIssue, type ActionState } from "@/lib/action-state";
import { afterFanout, fanoutNewEvent } from "@/features/notifications/fanout";
import { AccessError, requireMember } from "@/lib/auth";
import { zonedLocalToIso } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

import {
  CreateEventInput,
  DeleteEventInput,
  SetRsvpInput,
  UpdateEventInput,
} from "./schema";

const noAccess = (e: unknown) =>
  e instanceof AccessError
    ? fail(e.message)
    : fail("Something went wrong. Try again.");

type ServerClient = Awaited<ReturnType<typeof createClient>>;

async function viewerTimeZone(supabase: ServerClient, userId: string) {
  const { data } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .maybeSingle();
  return data?.timezone || "UTC";
}

function readEventForm(formData: FormData) {
  const text = (k: string) => (formData.get(k) as string | null) ?? undefined;
  return {
    groupId: formData.get("groupId"),
    eventId: formData.get("eventId") ?? undefined,
    title: formData.get("title"),
    description: text("description"),
    location: text("location"),
    startsAt: formData.get("startsAt"),
    endsAt: text("endsAt"),
    allDay: formData.get("allDay") === "on",
  };
}

/** Times arrive as wall-clock in the viewer's profile time zone; store instants. */
function toRow(
  data: {
    title: string;
    description: string | null;
    location: string | null;
    startsAt: string;
    endsAt: string | null;
    allDay: boolean;
  },
  timeZone: string,
) {
  const startLocal = data.allDay
    ? `${data.startsAt.slice(0, 10)}T00:00`
    : data.startsAt;
  return {
    title: data.title,
    description: data.description,
    location: data.location,
    starts_at: zonedLocalToIso(startLocal, timeZone),
    ends_at: data.endsAt ? zonedLocalToIso(data.endsAt, timeZone) : null,
    all_day: data.allDay,
    timezone: timeZone,
  };
}

export async function createEvent(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = CreateEventInput.safeParse(readEventForm(formData));
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  let member;
  try {
    member = await requireMember(supabase, parsed.data.groupId);
  } catch (e) {
    return noAccess(e);
  }
  const tz = await viewerTimeZone(supabase, member.id);

  // created_by defaults to auth.uid(); the album is created by a trigger.
  const { data, error } = await supabase
    .from("events")
    .insert({ group_id: parsed.data.groupId, ...toRow(parsed.data, tz) })
    .select("id")
    .single();
  if (error) return fail("We couldn't add the event. Try again.");

  const groupId = parsed.data.groupId;
  const actorId = member.id;
  await afterFanout(() =>
    fanoutNewEvent(supabase, actorId, { groupId, eventId: data.id }),
  );

  revalidatePath(`/g/${parsed.data.groupId}/events`);
  redirect(`/g/${parsed.data.groupId}/events/${data.id}`);
}

export async function updateEvent(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = UpdateEventInput.safeParse(readEventForm(formData));
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  let member;
  try {
    member = await requireMember(supabase, parsed.data.groupId);
  } catch (e) {
    return noAccess(e);
  }
  const tz = await viewerTimeZone(supabase, member.id);

  // RLS allows only the creator or an admin to update.
  const { data, error } = await supabase
    .from("events")
    .update(toRow(parsed.data, tz))
    .eq("group_id", parsed.data.groupId)
    .eq("id", parsed.data.eventId)
    .select("id");
  if (error || !data?.length)
    return fail(
      "We couldn't save the event. Only the person who added it or an admin can change it.",
    );

  revalidatePath(`/g/${parsed.data.groupId}/events`, "layout");
  return { ok: true, message: "Saved." };
}

export async function deleteEvent(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = DeleteEventInput.safeParse({
    groupId: formData.get("groupId"),
    eventId: formData.get("eventId"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  try {
    await requireMember(supabase, parsed.data.groupId);
  } catch (e) {
    return noAccess(e);
  }

  const { data, error } = await supabase
    .from("events")
    .delete()
    .eq("group_id", parsed.data.groupId)
    .eq("id", parsed.data.eventId)
    .select("id");
  if (error || !data?.length)
    return fail(
      "We couldn't delete the event. Only the person who added it or an admin can.",
    );

  revalidatePath(`/g/${parsed.data.groupId}/events`);
  redirect(`/g/${parsed.data.groupId}/events`);
}

export async function setRsvp(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = SetRsvpInput.safeParse({
    groupId: formData.get("groupId"),
    eventId: formData.get("eventId"),
    status: formData.get("status"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  let member;
  try {
    member = await requireMember(supabase, parsed.data.groupId);
  } catch (e) {
    return noAccess(e);
  }

  // Clients may update only `status`, so update first and insert if there's no row yet.
  const { data: updated, error: updateError } = await supabase
    .from("event_rsvps")
    .update({ status: parsed.data.status })
    .eq("event_id", parsed.data.eventId)
    .eq("user_id", member.id)
    .select("event_id");
  if (updateError) return fail("We couldn't save your answer. Try again.");

  if (!updated?.length) {
    const { error } = await supabase.from("event_rsvps").insert({
      group_id: parsed.data.groupId,
      event_id: parsed.data.eventId,
      status: parsed.data.status,
    });
    if (error) return fail("We couldn't save your answer. Try again.");
  }

  revalidatePath(`/g/${parsed.data.groupId}/events`, "layout");
  return { ok: true };
}
