import { timingSafeEqual } from "node:crypto";

import { photoPromptWindow } from "@/features/events/schema";
import { createAdminClient } from "@/lib/supabase/admin";

function authorized(header: string | null) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Hourly (vercel.json). Marks events that ended 2–24 hours ago as prompted.
 * Notifications arrive in M7; until then this only sets photo_prompt_sent_at.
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
    .select("id");
  if (error) return Response.json({ error: "Failed" }, { status: 500 });

  // TODO(M7): notify members who RSVP'd going or maybe.
  return Response.json({ prompted: data.length });
}
