import { z } from "zod";

export function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const DisplayName = z
  .string()
  .trim()
  .min(1, "Enter your name.")
  .max(60, "Use 60 characters or fewer.");

export const TimeZone = z
  .string()
  .trim()
  .max(64)
  .refine(isValidTimeZone, "Choose a time zone from the list.");

export const ProfileInput = z.object({
  displayName: DisplayName,
  timezone: TimeZone,
  next: z.string().optional(),
});
