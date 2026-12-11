"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { fail, firstIssue, type ActionState } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

import { ProfileInput } from "./schema";

async function saveProfile(formData: FormData) {
  const parsed = ProfileInput.safeParse({
    displayName: formData.get("displayName"),
    timezone: formData.get("timezone"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) } as const;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      timezone: parsed.data.timezone,
    })
    .eq("id", user.id);
  if (error) return { error: "We couldn't save that. Try again." } as const;
  return { next: parsed.data.next } as const;
}

/** First-run: set your name, then carry on to where you were going. */
export async function completeWelcome(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const result = await saveProfile(formData);
  if ("error" in result) return fail(result.error!);
  redirect(safeNextPath(result.next));
}

export async function updateProfile(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const result = await saveProfile(formData);
  if ("error" in result) return fail(result.error!);
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}
