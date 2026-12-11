import { photoPromptWindow } from "@/features/events/schema";
import { cronAuthorized as authorized } from "@/lib/cron";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Hourly (vercel.json). Marks events that ended 2–24 hours ago as prompted.
 * and notifies everyone who RSVP'd going or maybe (push goes out on the next
 * push cron run).
 * Returns a count only, never event content.
 */
export async function GET(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { endedAfter, endedBefore } = photoPromptWindow(new Date());
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("events")
    .update({ photo_prompt_sent_at: new Date().toISOString() })
    .is("photo_prompt_sent_at", null)
    .gte("ends_at", endedAfter)
    .lte("ends_at", endedBefore)
    .select("id, group_id");
  if (error) return Response.json({ error: "Failed" }, { status: 500 });

  let notified = 0;
  if (data.length) {
    const { data: rsvps } = await supabase
      .from("event_rsvps")
      .select("event_id, group_id, user_id")
      .in(
        "event_id",
        data.map((e) => e.id),
      )
      .in("status", ["going", "maybe"]);
    const rows = (rsvps ?? []).map((r) => ({
      user_id: r.user_id,
      group_id: r.group_id,
      type: "photo_prompt",
      actor_id: null,
      subject: { event_id: r.event_id },
    }));
    if (rows.length) {
      const { error: notifyError } = await supabase
        .from("notifications")
        .insert(rows);
      if (!notifyError) notified = rows.length;
    }
  }
  return Response.json({ prompted: data.length, notified });
}
