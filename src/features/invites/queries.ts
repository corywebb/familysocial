import "server-only";

import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Invite links still usable. Admins only (RLS returns nothing to others). */
export async function listActiveInvites(
  supabase: ServerClient,
  groupId: string,
) {
  const { data, error } = await supabase
    .from("group_invites")
    .select(
      "id, created_at, expires_at, use_count, max_uses, role, profiles(display_name)",
    )
    .eq("group_id", groupId)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data
    .filter((i) => i.max_uses === null || i.use_count < i.max_uses)
    .map((i) => ({
      id: i.id,
      createdAt: i.created_at,
      expiresAt: i.expires_at,
      useCount: i.use_count,
      createdBy: i.profiles?.display_name ?? "Someone",
    }));
}

export type InvitePreview = {
  status: "ok" | "not_found" | "revoked" | "expired" | "used_up";
  groupId: string | null;
  groupName: string | null;
  inviterName: string | null;
  memberCount: number | null;
  alreadyMember: boolean;
};

export async function getInvitePreview(
  supabase: ServerClient,
  token: string,
): Promise<InvitePreview> {
  const { data } = await supabase.rpc("invite_preview", { p_token: token });
  const row = data?.[0];
  if (!row) {
    return {
      status: "not_found",
      groupId: null,
      groupName: null,
      inviterName: null,
      memberCount: null,
      alreadyMember: false,
    };
  }
  return {
    status: row.status as InvitePreview["status"],
    groupId: row.group_id,
    groupName: row.group_name,
    inviterName: row.inviter_name,
    memberCount: row.member_count,
    alreadyMember: row.already_member,
  };
}
