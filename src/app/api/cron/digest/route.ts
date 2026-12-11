import {
  bucketDigest,
  type DigestActivity,
  newThingsLine,
} from "@/features/notifications/schema";
import { cronAuthorized } from "@/lib/cron";
import { sendEmail } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Weekly digest (vercel.json, Sunday evening UTC). Emails members with
 * digest = true a count of what's new per group: no content text.
 * Service role: cron only.
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = createAdminClient();
  const now = new Date();
  const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const nextWeek = new Date(
    now.getTime() + 7 * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data: members, error } = await supabase
    .from("group_members")
    .select("user_id, group_id, groups(name)")
    .eq("digest", true);
  if (error) return Response.json({ error: "Failed" }, { status: 500 });
  if (!members.length) return Response.json({ sent: 0 });

  const groupIds = [...new Set(members.map((m) => m.group_id))];
  const [posts, events, discussions] = await Promise.all([
    supabase
      .from("posts")
      .select("group_id, author_id")
      .in("group_id", groupIds)
      .gte("created_at", since),
    supabase
      .from("events")
      .select("group_id, created_by")
      .in("group_id", groupIds)
      .gte("starts_at", now.toISOString())
      .lte("starts_at", nextWeek),
    supabase
      .from("discussions")
      .select("group_id")
      .in("group_id", groupIds)
      .gte("last_activity_at", since),
  ]);
  const activity: (DigestActivity & { by?: string | null })[] = [
    ...(posts.data ?? []).map((p) => ({
      groupId: p.group_id,
      kind: "post" as const,
      by: p.author_id,
    })),
    ...(events.data ?? []).map((e) => ({
      groupId: e.group_id,
      kind: "event" as const,
    })),
    ...(discussions.data ?? []).map((d) => ({
      groupId: d.group_id,
      kind: "discussion" as const,
    })),
  ];

  const byUser = new Map<string, { id: string; name: string }[]>();
  for (const m of members) {
    byUser.set(m.user_id, [
      ...(byUser.get(m.user_id) ?? []),
      { id: m.group_id, name: m.groups?.name ?? "Your group" },
    ]);
  }

  let sent = 0;
  for (const [userId, groups] of byUser) {
    // Your own posts aren't news to you.
    const buckets = bucketDigest(
      groups,
      activity.filter((a) => a.by !== userId),
    );
    if (!buckets.length) continue;
    const { data: user } = await supabase.auth.admin.getUserById(userId);
    const to = user.user?.email;
    if (!to) continue;
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
    const lines = buckets.map((b) => {
      const parts = [
        b.post && `${b.post} ${b.post === 1 ? "post" : "posts"}`,
        b.event && `${b.event} upcoming ${b.event === 1 ? "event" : "events"}`,
        b.discussion &&
          `${b.discussion} active ${b.discussion === 1 ? "discussion" : "discussions"}`,
      ].filter(Boolean);
      return `${newThingsLine(b.total, b.name)}: ${parts.join(", ")}.\n${site}/g/${b.groupId}`;
    });
    const result = await sendEmail({
      to,
      subject:
        buckets.length === 1
          ? newThingsLine(buckets[0].total, buckets[0].name)
          : "Your week in FamilySocial",
      text: `Here's what happened this week.\n\n${lines.join("\n\n")}\n\nYou can turn this email off in Settings.`,
    });
    if (result.ok) sent++;
  }
  return Response.json({ sent });
}
