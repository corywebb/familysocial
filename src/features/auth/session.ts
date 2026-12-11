import "server-only";

import type { createClient } from "@/lib/supabase/server";

/** Holds where to go after a sign-in that finishes through the email link. */
export const NEXT_COOKIE = "fs_next";

/** After any sign-in: ask for a name first if we don't have one yet. */
export async function postSignInPath(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  next: string,
) {
  const { data } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .maybeSingle();
  if (!data?.display_name) return `/welcome?next=${encodeURIComponent(next)}`;
  return next;
}
