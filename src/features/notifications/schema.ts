import { z } from "zod";

export const NOTIFICATION_TYPES = [
  "new_post",
  "mention",
  "tag",
  "comment",
  "reply",
  "discussion_reply",
  "event_reminder",
  "photo_prompt",
  "new_event",
  "new_member",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFY_LEVELS = ["all", "highlights", "off"] as const;
export type NotifyLevel = (typeof NOTIFY_LEVELS)[number];

/** Types that still reach someone on "Highlights": things about them or that need them. */
export const HIGHLIGHT_TYPES: ReadonlySet<NotificationType> = new Set([
  "mention",
  "tag",
  "reply",
  "discussion_reply",
  "event_reminder",
  "photo_prompt",
]);

/** Whether a push should be sent for this type at this level. Unknown levels act like "all". */
export function allowsPush(level: string | null | undefined, type: string) {
  if (level === "off") return false;
  if (level === "highlights")
    return HIGHLIGHT_TYPES.has(type as NotificationType);
  return true;
}

export type NotificationRow = {
  user_id: string;
  group_id: string;
  type: NotificationType;
  subject: Record<string, string>;
};

/**
 * Recipients for a fan-out: never the actor, no duplicates, and anyone who
 * already gets a more specific notification (e.g. a tag) is left out.
 */
export function audience(
  candidates: Iterable<string | null | undefined>,
  actorId: string,
  exclude: Iterable<string> = [],
) {
  const skip = new Set([actorId, ...exclude]);
  const out = new Set<string>();
  for (const id of candidates) if (id && !skip.has(id)) out.add(id);
  return [...out];
}

/** Who hears about a new comment: the parent's author gets "reply", the content's author "comment". */
export function commentRecipients(input: {
  actorId: string;
  contentAuthorId: string | null;
  parentAuthorId: string | null;
}) {
  const out: { userId: string; type: "comment" | "reply" }[] = [];
  const { actorId, contentAuthorId, parentAuthorId } = input;
  if (parentAuthorId && parentAuthorId !== actorId)
    out.push({ userId: parentAuthorId, type: "reply" });
  if (
    contentAuthorId &&
    contentAuthorId !== actorId &&
    contentAuthorId !== parentAuthorId
  )
    out.push({ userId: contentAuthorId, type: "comment" });
  return out;
}

const VERBS: Record<NotificationType, string> = {
  new_post: "shared a new post",
  mention: "mentioned you",
  tag: "tagged you in a post",
  comment: "commented on your post",
  reply: "replied to you",
  discussion_reply: "replied in a discussion you started",
  event_reminder: "An event is coming up",
  photo_prompt: "Share your photos from the event",
  new_event: "added a new event",
  new_member: "joined the group",
};

/** A plain sentence for the in-app list. No content text, only who did what. */
export function describe(type: string, actorName: string | null) {
  const verb = VERBS[type as NotificationType] ?? "Something new";
  if (type === "event_reminder" || type === "photo_prompt") return `${verb}.`;
  return `${actorName ?? "Someone"} ${verb}.`;
}

/** Short, generic push text: group name and kind, never content. */
export function pushText(type: string, groupName: string) {
  const what: Record<string, string> = {
    new_post: "New post",
    mention: "You were mentioned",
    tag: "You were tagged",
    comment: "New comment",
    reply: "New reply",
    discussion_reply: "New reply in a discussion",
    event_reminder: "Event reminder",
    photo_prompt: "Share your event photos",
    new_event: "New event",
    new_member: "New member",
  };
  return { title: groupName, body: what[type] ?? "Something new" };
}

/** Where tapping a notification goes. Subject holds ids only. */
export function hrefFor(groupId: string, type: string, subject: unknown) {
  const s = (subject ?? {}) as Record<string, unknown>;
  const id = (k: string) =>
    typeof s[k] === "string" ? (s[k] as string) : null;
  const base = `/g/${groupId}`;
  if (id("discussion_id")) return `${base}/discussions/${id("discussion_id")}`;
  if (id("event_id")) return `${base}/events/${id("event_id")}`;
  if (type === "new_member") return `${base}/members`;
  return base;
}

export type DigestActivity = {
  groupId: string;
  kind: "post" | "event" | "discussion";
};

/** Count activity per group for one person's digest. Groups with nothing new are left out. */
export function bucketDigest(
  groups: { id: string; name: string }[],
  activity: DigestActivity[],
) {
  const byGroup = new Map(
    groups.map((g) => [
      g.id,
      { groupId: g.id, name: g.name, post: 0, event: 0, discussion: 0 },
    ]),
  );
  for (const a of activity) {
    const b = byGroup.get(a.groupId);
    if (b) b[a.kind] += 1;
  }
  return [...byGroup.values()]
    .map((b) => ({ ...b, total: b.post + b.event + b.discussion }))
    .filter((b) => b.total > 0);
}

/** "3 new things in Webb Family" */
export function newThingsLine(total: number, groupName: string) {
  return `${total} new ${total === 1 ? "thing" : "things"} in ${groupName}`;
}

export const GroupNotifySettingsInput = z.object({
  groupId: z.uuid(),
  notifyLevel: z.enum(NOTIFY_LEVELS),
  digest: z.preprocess((v) => v === "on" || v === true, z.boolean()),
});

export const PushSubscriptionInput = z.object({
  endpoint: z.url().startsWith("https://").max(2048),
  keys: z.object({
    p256dh: z.string().min(1).max(256),
    auth: z.string().min(1).max(256),
  }),
});
