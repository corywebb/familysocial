import "server-only";

import { redirect } from "next/navigation";

import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export type Role = "owner" | "admin" | "member";

export class AccessError extends Error {
  constructor(message = "You don't have access to that.") {
    super(message);
    this.name = "AccessError";
  }
}

/** The signed-in user's id, or null. Validates the JWT (never trusts the cookie alone). */
export async function getUserId(supabase: ServerClient) {
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
}

/** For pages: the signed-in user's id, or a redirect to sign-in that comes back here. */
export async function requireUserOrRedirect(
  supabase: ServerClient,
  returnTo: string,
) {
  const userId = await getUserId(supabase);
  if (!userId) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
  return userId;
}

/** For Server Actions: the signed-in user's id, or throws. */
export async function requireUser(supabase: ServerClient) {
  const userId = await getUserId(supabase);
  if (!userId) throw new AccessError("Please sign in again.");
  return { id: userId };
}

/** The caller's role in a group, or null. RLS still enforces every read and write. */
export async function getRole(
  supabase: ServerClient,
  groupId: string,
): Promise<Role | null> {
  const { data } = await supabase.rpc("group_role", { gid: groupId });
  return (data as Role | null) ?? null;
}

/** Signed in and a member of the group, or throws. */
export async function requireMember(supabase: ServerClient, groupId: string) {
  const user = await requireUser(supabase);
  const role = await getRole(supabase, groupId);
  if (!role) throw new AccessError();
  return { ...user, role };
}

/** Signed in and an owner or admin of the group, or throws. */
export async function requireAdmin(supabase: ServerClient, groupId: string) {
  const member = await requireMember(supabase, groupId);
  if (member.role === "member") throw new AccessError();
  return member;
}
