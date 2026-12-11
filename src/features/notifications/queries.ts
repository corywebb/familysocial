import "server-only";

import type { createClient } from "@/lib/supabase/server";

import { describe, hrefFor, type NotifyLevel } from "./schema";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Whether the caller has anything unread. RLS limits rows to their own, in groups they're still in. */
export async function hasUnread(supabase: ServerClient, userId: string) {
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  return (count ?? 0) > 0;
}

/** Newest first, grouped by group (groups ordered by their newest item). */
export async function listNotifications(
  supabase: ServerClient,
  userId: string,
) {
  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id, group_id, type, subject, read_at, created_at, groups(name), actor:profiles!notifications_actor_id_fkey(display_name)",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;

  const groups = new Map<
    string,
    {
      groupId: string;
      name: string;
      items: {
        id: string;
        text: string;
        href: string;
        unread: boolean;
        createdAt: string;
      }[];
    }
  >();
  for (const n of data) {
    let g = groups.get(n.group_id);
    if (!g) {
      g = {
        groupId: n.group_id,
        name: n.groups?.name ?? "Your group",
        items: [],
      };
      groups.set(n.group_id, g);
    }
    g.items.push({
      id: n.id,
      text: describe(n.type, n.actor?.display_name ?? null),
      href: hrefFor(n.group_id, n.type, n.subject),
      unread: !n.read_at,
      createdAt: n.created_at,
    });
  }
  return [...groups.values()];
}

/** The caller's per-group notification settings. */
export async function listMyNotifySettings(
  supabase: ServerClient,
  userId: string,
) {
  const { data, error } = await supabase
    .from("group_members")
    .select("group_id, notify_level, digest, groups(name)")
    .eq("user_id", userId);
  if (error) throw error;
  return data
    .map((m) => ({
      groupId: m.group_id,
      name: m.groups?.name ?? "Your group",
      notifyLevel: m.notify_level as NotifyLevel,
      digest: m.digest,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
