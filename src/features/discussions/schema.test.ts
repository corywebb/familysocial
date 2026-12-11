import { describe, expect, it } from "vitest";

import {
  buildThread,
  countUnread,
  CreateTopicInput,
  PostReplyInput,
  TopicFlagInput,
  type ReplyRow,
} from "./schema";

const G = "00000000-0000-4000-8000-000000000001";
const D = "00000000-0000-4000-8000-000000000002";
const P = "00000000-0000-4000-8000-000000000003";

describe("discussion schemas", () => {
  it("trims topics and turns an empty body into null", () => {
    const t = CreateTopicInput.parse({
      groupId: G,
      title: "  Thanksgiving ",
      body: "  ",
    });
    expect(t).toEqual({ groupId: G, title: "Thanksgiving", body: null });
    expect(CreateTopicInput.safeParse({ groupId: G, title: " " }).success).toBe(
      false,
    );
    expect(
      CreateTopicInput.safeParse({ groupId: G, title: "x".repeat(201) })
        .success,
    ).toBe(false);
  });

  it("validates replies and normalizes the parent", () => {
    expect(
      PostReplyInput.parse({ groupId: G, discussionId: D, body: " hi " }),
    ).toEqual({
      groupId: G,
      discussionId: D,
      parentId: null,
      body: "hi",
    });
    expect(
      PostReplyInput.parse({
        groupId: G,
        discussionId: D,
        parentId: "",
        body: "a",
      }).parentId,
    ).toBeNull();
    expect(
      PostReplyInput.parse({
        groupId: G,
        discussionId: D,
        parentId: P,
        body: "a",
      }).parentId,
    ).toBe(P);
    expect(
      PostReplyInput.safeParse({ groupId: G, discussionId: D, body: "  " })
        .success,
    ).toBe(false);
    expect(
      PostReplyInput.safeParse({
        groupId: G,
        discussionId: D,
        parentId: "nope",
        body: "a",
      }).success,
    ).toBe(false);
  });

  it("parses on/off flags", () => {
    expect(
      TopicFlagInput.parse({ groupId: G, discussionId: D, value: "on" }).value,
    ).toBe(true);
    expect(
      TopicFlagInput.parse({ groupId: G, discussionId: D, value: "off" }).value,
    ).toBe(false);
    expect(
      TopicFlagInput.safeParse({ groupId: G, discussionId: D, value: "yes" })
        .success,
    ).toBe(false);
  });
});

const row = (
  id: string,
  parentId: string | null,
  minute: number,
): ReplyRow => ({
  id,
  parentId,
  authorName: id,
  body: id,
  deleted: false,
  createdAt: `2026-12-10T10:${String(minute).padStart(2, "0")}:00Z`,
});

describe("buildThread", () => {
  it("nests two levels and flattens deeper replies under level 2", () => {
    const tree = buildThread([
      row("d", "c", 4), // out of order on purpose
      row("a", null, 1),
      row("b", "a", 2),
      row("c", "b", 3),
      row("e", "d", 5),
      row("f", null, 6),
    ]);
    expect(tree.map((n) => n.id)).toEqual(["a", "f"]);
    const b = tree[0]!.children[0]!;
    expect(b.id).toBe("b");
    expect(b.depth).toBe(1);
    expect(b.children.map((n) => [n.id, n.depth])).toEqual([
      ["c", 2],
      ["d", 2],
      ["e", 2],
    ]);
    expect(b.children.every((n) => n.children.length === 0)).toBe(true);
  });

  it("treats replies with a missing parent as top level", () => {
    const tree = buildThread([row("x", "gone", 1)]);
    expect(tree[0]).toMatchObject({ id: "x", depth: 0 });
  });
});

describe("countUnread", () => {
  const times = ["2026-12-10T10:00:00Z", "2026-12-10T11:00:00Z"];
  it("counts replies after last read", () => {
    expect(countUnread(times, "2026-12-10T10:30:00Z", true)).toBe(1);
    expect(countUnread(times, null, true)).toBe(2);
    expect(countUnread(times, "2026-12-10T11:00:00Z", true)).toBe(0);
  });
  it("shows nothing when not following", () => {
    expect(countUnread(times, null, false)).toBe(0);
  });
});
