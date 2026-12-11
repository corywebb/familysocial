"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { fail, firstIssue, type ActionState } from "@/lib/action-state";
import { safeNextPath } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

import { CodeInput, EmailInput } from "./schema";
import { NEXT_COOKIE, postSignInPath } from "./session";

function friendlyAuthError(message: string, status?: number) {
  if (status === 429 || /rate limit|too many/i.test(message)) {
    return "Too many tries. Wait a minute, then try again.";
  }
  if (/expired|invalid/i.test(message)) {
    return "That code didn't work. It may have expired. Check the newest email, or send a new code.";
  }
  return "Something went wrong signing in. Try again in a moment.";
}

export async function requestCode(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = EmailInput.safeParse({
    email: formData.get("email"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { shouldCreateUser: true },
  });
  if (error) return fail(friendlyAuthError(error.message, error.status));

  (await cookies()).set(NEXT_COOKIE, safeNextPath(parsed.data.next), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60,
    path: "/",
  });

  return { ok: true, data: { email: parsed.data.email } };
}

export async function verifyCode(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = CodeInput.safeParse({
    email: formData.get("email"),
    code: formData.get("code"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.code,
    type: "email",
  });
  if (error || !data.user) {
    return fail(friendlyAuthError(error?.message ?? "invalid", error?.status));
  }

  (await cookies()).delete(NEXT_COOKIE);
  redirect(
    await postSignInPath(
      supabase,
      data.user.id,
      safeNextPath(parsed.data.next),
    ),
  );
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
