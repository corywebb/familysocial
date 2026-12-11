import { z } from "zod";

export const RsvpStatus = z.enum(["going", "maybe", "no"]);
export type RsvpStatus = z.infer<typeof RsvpStatus>;

export const rsvpLabel: Record<RsvpStatus, string> = {
  going: "Going",
  maybe: "Maybe",
  no: "Can't go",
};

const LocalDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time.");

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((v) => (v ? v : null));

const EventFields = z.object({
  groupId: z.uuid(),
  title: z
    .string()
    .trim()
    .min(1, "Give the event a name.")
    .max(200, "Use 200 characters or fewer."),
  description: optionalText(10000, "Use 10,000 characters or fewer."),
  location: optionalText(500, "Use 500 characters or fewer."),
  startsAt: LocalDateTime,
  endsAt: z
    .union([LocalDateTime, z.literal("")])
    .optional()
    .transform((v) => (v ? v : null)),
  allDay: z.boolean().default(false),
});

// Both times are wall-clock in the same zone, so string order is time order.
const endsAfterStart = (v: { startsAt: string; endsAt: string | null }) =>
  !v.endsAt || v.endsAt >= v.startsAt;
const endsMessage = {
  message: "The end can't be before the start.",
  path: ["endsAt"],
};

export const CreateEventInput = EventFields.refine(endsAfterStart, endsMessage);
export const UpdateEventInput = EventFields.extend({
  eventId: z.uuid(),
}).refine(endsAfterStart, endsMessage);
export const DeleteEventInput = z.object({
  groupId: z.uuid(),
  eventId: z.uuid(),
});
export const SetRsvpInput = z.object({
  groupId: z.uuid(),
  eventId: z.uuid(),
  status: RsvpStatus,
});

const HOUR = 60 * 60 * 1000;

/** Events whose end falls in [now - 24h, now - 2h] get a photo prompt. */
export function photoPromptWindow(now: Date) {
  return {
    endedAfter: new Date(now.getTime() - 24 * HOUR).toISOString(),
    endedBefore: new Date(now.getTime() - 2 * HOUR).toISOString(),
  };
}

export function isInPhotoPromptWindow(endsAt: string, now: Date) {
  const { endedAfter, endedBefore } = photoPromptWindow(now);
  const t = new Date(endsAt).getTime();
  return (
    t >= new Date(endedAfter).getTime() && t <= new Date(endedBefore).getTime()
  );
}
