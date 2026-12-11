import { sendNotification, setVapidDetails } from "web-push";

import { allowsPush, hrefFor, pushText } from "@/features/notifications/schema";
import { cronAuthorized } from "@/lib/cron";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Sends Web Push for notifications not yet pushed. Called right after a
 * fan-out and every minute by cron (vercel.json). Service role: cron only.
 * Push text is the group name and kind only, never content.
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    return Response.json({ error: "Push not configured" }, { status: 503 });
  }
  setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:hello@familysocial.app",
    publicKey,
    privateKey,
  );

  const supabase = createAdminClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: queue, error } = await supabase
    .from("notifications")
    .select("id, user_id, group_id, type, subject")
    .is("push_sent_at", null)
    .gte("created_at", since)
    .order("created_at")
    .limit(200);
  if (error) return Response.json({ error: "Failed" }, { status: 500 });
  if (!queue.length) return Response.json({ sent: 0, skipped: 0 });

  // Claim the batch first so overlapping runs don't double-send.
  const ids = queue.map((n) => n.id);
  const { data: claimed } = await supabase
    .from("notifications")
    .update({ push_sent_at: new Date().toISOString() })
    .in("id", ids)
    .is("push_sent_at", null)
    .select("id");
  const mine = new Set(claimed?.map((c) => c.id));
  const batch = queue.filter((n) => mine.has(n.id));

  const userIds = [...new Set(batch.map((n) => n.user_id))];
  const groupIds = [...new Set(batch.map((n) => n.group_id))];
  const [{ data: members }, { data: groups }, { data: subs }] =
    await Promise.all([
      supabase
        .from("group_members")
        .select("user_id, group_id, notify_level")
        .in("user_id", userIds)
        .in("group_id", groupIds),
      supabase.from("groups").select("id, name").in("id", groupIds),
      supabase
        .from("push_subscriptions")
        .select("id, user_id, endpoint, p256dh, auth")
        .in("user_id", userIds),
    ]);
  const level = new Map(
    members?.map((m) => [`${m.user_id}:${m.group_id}`, m.notify_level]),
  );
  const groupName = new Map(groups?.map((g) => [g.id, g.name]));

  let sent = 0;
  let skipped = 0;
  const dead = new Set<string>();
  for (const n of batch) {
    const lvl = level.get(`${n.user_id}:${n.group_id}`);
    // No membership row: they left the group. Never push.
    if (!lvl || !allowsPush(lvl, n.type)) {
      skipped++;
      continue;
    }
    const payload = JSON.stringify({
      ...pushText(n.type, groupName.get(n.group_id) ?? "FamilySocial"),
      url: hrefFor(n.group_id, n.type, n.subject),
      tag: n.group_id,
    });
    for (const s of subs ?? []) {
      if (s.user_id !== n.user_id || dead.has(s.id)) continue;
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { TTL: 60 * 60 * 24 },
        );
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) dead.add(s.id);
      }
    }
  }
  if (dead.size) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .in("id", [...dead]);
  }
  return Response.json({ sent, skipped, removed: dead.size });
}
