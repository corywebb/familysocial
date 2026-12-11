import { z } from "zod";

export const PAGE_SIZE = 20;
/** The single reaction we offer. Only the person who reacted ever sees it. */
export const LOVE = "❤️";

const id = z.uuid();
const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .optional()
    .transform((v) => (v ? v : undefined));

export const CreatePostInput = z
  .object({
    groupId: id,
    kind: z.enum(["post", "status"]).default("post"),
    body: z
      .string()
      .trim()
      .min(1, "Write something to share.")
      .max(10000, "Use 10,000 characters or fewer."),
    place: optionalText(200, "Use 200 characters or fewer for the place."),
    tags: z.array(id).max(50).default([]),
    targets: z.array(id).max(20, "Pick 20 groups or fewer.").default([]),
  })
  .transform((v) => ({
    ...v,
    // The current group is always a target, listed first, with no duplicates.
    targets: [...new Set([v.groupId, ...v.targets])],
    // Place and tags belong to a status; a plain post keeps neither.
    place: v.kind === "status" ? v.place : undefined,
    tags: v.kind === "status" ? [...new Set(v.tags)] : [],
  }));

export const DeletePostInput = z.object({ groupId: id, postId: id });

export const AddCommentInput = z.object({
  groupId: id,
  postId: id,
  parentId: z
    .union([id, z.literal("")])
    .optional()
    .transform((v) => v || null),
  body: z
    .string()
    .trim()
    .min(1, "Write a comment first.")
    .max(10000, "Use 10,000 characters or fewer."),
});

export const ToggleReactionInput = z.object({ groupId: id, postId: id });

/** Feed cursor: the (created_at, id) of the last post on the previous page. */
export const Cursor = z.object({
  createdAt: z.iso.datetime({ offset: true }),
  id,
});
export type Cursor = z.infer<typeof Cursor>;

export function encodeCursor(c: Cursor) {
  return Buffer.from(JSON.stringify(c)).toString("base64url");
}

export function decodeCursor(raw: unknown): Cursor | null {
  if (typeof raw !== "string" || raw.length > 200) return null;
  try {
    const parsed = Cursor.safeParse(
      JSON.parse(Buffer.from(raw, "base64url").toString("utf8")),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export type CommentNode<T extends { id: string; parentId: string | null }> =
  T & { replies: T[] };

/**
 * Comments nest two levels: top-level comments, and replies under them.
 * A reply to a reply is shown flat under its top-level comment.
 */
export function threadComments<
  T extends { id: string; parentId: string | null },
>(comments: T[]): CommentNode<T>[] {
  const byId = new Map(comments.map((c) => [c.id, c]));
  const rootOf = (c: T): string => {
    let cur = c;
    const seen = new Set<string>();
    while (cur.parentId && byId.has(cur.parentId) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = byId.get(cur.parentId)!;
    }
    return cur.id;
  };
  const roots = new Map<string, CommentNode<T>>();
  for (const c of comments) {
    if (!c.parentId || !byId.has(c.parentId))
      roots.set(c.id, { ...c, replies: [] });
  }
  for (const c of comments) {
    if (roots.has(c.id)) continue;
    roots.get(rootOf(c))?.replies.push(c);
  }
  return [...roots.values()];
}
