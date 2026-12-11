"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { fail, firstIssue, type ActionState } from "@/lib/action-state";
import { AccessError, requireAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import {
  AcceptInviteInput,
  CreateInviteInput,
  INVITE_TTL_DAYS,
  RevokeInviteInput,
} from "./schema";
import { generateInviteToken } from "./token";

async function appOrigin() {
  // Prefer the configured URL so a misconfigured proxy can't change invite links.
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto =
    h.get("x-forwarded-proto") ??
    (host?.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function createInvite(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = CreateInviteInput.safeParse({
    groupId: formData.get("groupId"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  try {
    await requireAdmin(supabase, parsed.data.groupId);
  } catch (e) {
    return fail(
      e instanceof AccessError
        ? "Only admins can invite people."
        : "Try again.",
    );
  }

  const { token, hash } = generateInviteToken();
  const expiresAt = new Date(
    Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000,
  );
  // created_by defaults to auth.uid(); role defaults to member.
  const { error } = await supabase.from("group_invites").insert({
    group_id: parsed.data.groupId,
    token_hash: hash,
    expires_at: expiresAt.toISOString(),
  });
  if (error) return fail("We couldn't make an invite link. Try again.");

  revalidatePath(`/g/${parsed.data.groupId}/members`);
  // The raw token is returned once, to the admin who made it, and never stored.
  return { ok: true, data: { url: `${await appOrigin()}/join/${token}` } };
}

export async function revokeInvite(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = RevokeInviteInput.safeParse({
    groupId: formData.get("groupId"),
    inviteId: formData.get("inviteId"),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  try {
    await requireAdmin(supabase, parsed.data.groupId);
  } catch {
    return fail("Only admins can turn off invite links.");
  }

  const { data, error } = await supabase
    .from("group_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", parsed.data.inviteId)
    .eq("group_id", parsed.data.groupId)
    .select("id");
  if (error || !data?.length)
    return fail("We couldn't turn off that link. Try again.");

  revalidatePath(`/g/${parsed.data.groupId}/members`);
  return { ok: true };
}

export async function acceptInvite(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = AcceptInviteInput.safeParse({ token: formData.get("token") });
  if (!parsed.success)
    return fail("This invite link isn't complete. Ask for a new one.");

  const supabase = await createClient();
  try {
    await requireUser(supabase);
  } catch {
    redirect(
      `/sign-in?next=${encodeURIComponent(`/join/${parsed.data.token}`)}`,
    );
  }

  const { data: groupId, error } = await supabase.rpc("accept_invite", {
    p_token: parsed.data.token,
  });
  if (error || !groupId) {
    if (error?.message === "group_full") {
      return fail(
        "This group is full. Ask the person who invited you to make room.",
      );
    }
    return fail(
      "This invite link no longer works. Ask the person who sent it for a new one.",
    );
  }

  revalidatePath("/home");
  redirect(`/g/${groupId}`);
}
