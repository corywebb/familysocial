import "server-only";

import type { Role } from "@/lib/auth";
import type { createClient } from "@/lib/supabase/server";

import { GroupId } from "./schema";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Groups the signed-in user belongs to (RLS limits the rows). */
export async function listMyGroups(supabase: ServerClient, userId: string) {
  const { data, error } = await supabase
    .from("groups")
    .select("id, name, type, created_at, group_members(count)")
    .order("name");
  if (error) throw error;

  const { data: roles } = await supabase
    .from("group_members")
    .select("group_id, role")
    .eq("user_id", userId);
  const roleByGroup = new Map(roles?.map((r) => [r.group_id, r.role as Role]));

  return data.map((g) => ({
    id: g.id,
    name: g.name,
    type: g.type as "family" | "general",
    memberCount: g.group_members[0]?.count ?? 0,
    role: roleByGroup.get(g.id) ?? null,
  }));
}

/** One group plus the caller's role, or null if it doesn't exist or they aren't a member. */
export async function getGroup(supabase: ServerClient, groupId: string) {
  if (!GroupId.safeParse(groupId).success) return null;
  const [{ data: group }, { data: role }] = await Promise.all([
    supabase
      .from("groups")
      .select("id, name, type, owner_id")
      .eq("id", groupId)
      .maybeSingle(),
    supabase.rpc("group_role", { gid: groupId }),
  ]);
  if (!group || !role) return null;
  return {
    ...group,
    type: group.type as "family" | "general",
    role: role as Role,
  };
}

export async function listMembers(supabase: ServerClient, groupId: string) {
  const { data, error } = await supabase
    .from("group_members")
    .select("user_id, role, joined_at, profiles(display_name)")
    .eq("group_id", groupId);
  if (error) throw error;

  const order: Record<Role, number> = { owner: 0, admin: 1, member: 2 };
  return data
    .map((m) => ({
      userId: m.user_id,
      role: m.role as Role,
      joinedAt: m.joined_at,
      name: m.profiles?.display_name ?? "New member",
    }))
    .sort(
      (a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name),
    );
}

export async function getMyProfile(supabase: ServerClient, userId: string) {
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, timezone")
    .eq("id", userId)
    .maybeSingle();
  return data;
}
