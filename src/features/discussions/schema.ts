import { z } from "zod";

const Id = z.uuid();

export const TopicTitle = z
  .string()
  .trim()
  .min(1, "Give your topic a title.")
  .max(200, "Use 200 characters or fewer.");

export const CreateTopicInput = z.object({
  groupId: Id,
  title: TopicTitle,
  body: z
    .string()
    .trim()
    .max(10000, "Use 10,000 characters or fewer.")
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .default(null),
});

export const PostReplyInput = z.object({
  groupId: Id,
  discussionId: Id,
  parentId: z
    .union([Id, z.literal("")])
    .nullable()
    .default(null)
    .transform((v) => (v ? v : null)),
  body: z
    .string()
    .trim()
    .min(1, "Write a reply first.")
    .max(10000, "Use 10,000 characters or fewer."),
});

export const TopicFlagInput = z.object({
  groupId: Id,
  discussionId: Id,
  value: z.enum(["on", "off"]).transform((v) => v === "on"),
});

export const TopicRefInput = z.object({ groupId: Id, discussionId: Id });

export type ReplyRow = {
  id: string;
  parentId: string | null;
  authorName: string;
  body: string;
  createdAt: string;
  deleted: boolean;
};

export type ReplyNode = ReplyRow & { depth: 0 | 1 | 2; children: ReplyNode[] };

/**
 * Builds the reply tree. Replies nest two levels deep (0, 1, 2); anything deeper
 * is flattened under its level-2 ancestor, in time order. Orphans become top level.
 */
export function buildThread(rows: ReplyRow[]): ReplyNode[] {
  const sorted = [...rows].sort(
    (a, b) =>
      Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
  const nodes = new Map<string, ReplyNode>();
  // For level-2 nodes: the level-1 node that holds them (and their flattened descendants).
  const holderOf = new Map<string, ReplyNode>();
  const roots: ReplyNode[] = [];
  for (const row of sorted) {
    const parent = row.parentId ? nodes.get(row.parentId) : undefined;
    let node: ReplyNode;
    if (!parent) {
      node = { ...row, depth: 0, children: [] };
      roots.push(node);
    } else if (parent.depth === 0) {
      node = { ...row, depth: 1, children: [] };
      parent.children.push(node);
    } else {
      // Level 2 or deeper: shown at level 2 under the nearest level-1 ancestor.
      const holder = parent.depth === 1 ? parent : holderOf.get(parent.id)!;
      node = { ...row, depth: 2, children: [] };
      holder.children.push(node);
      holderOf.set(row.id, holder);
    }
    nodes.set(row.id, node);
  }
  return roots;
}

export function countUnread(
  replyTimes: string[],
  lastReadAt: string | null,
  isFollowing: boolean,
) {
  if (!isFollowing) return 0;
  if (!lastReadAt) return replyTimes.length;
  const read = Date.parse(lastReadAt);
  return replyTimes.filter((t) => Date.parse(t) > read).length;
}
