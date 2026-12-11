import type { z } from "zod";

/** What every form Server Action returns to `useActionState`. */
export type ActionState = {
  ok: boolean;
  error?: string;
  message?: string;
  /** Extra data a form needs after success (e.g. a new invite link). */
  data?: Record<string, string>;
} | null;

export function firstIssue(
  error: z.ZodError,
  fallback = "Check the form and try again.",
) {
  return error.issues[0]?.message || fallback;
}

export const fail = (error: string): ActionState => ({ ok: false, error });
