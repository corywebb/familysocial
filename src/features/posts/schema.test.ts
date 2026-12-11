import { describe, expect, it } from "vitest";

import {
  AddCommentInput,
  CreatePostInput,
  decodeCursor,
  encodeCursor,
  threadComments,
} from "./schema";

const g1 = "11111111-1111-4111-8111-111111111111";
const g2 = "22222222-2222-4222-8222-222222222222";
const u1 = "33333333-3333-4333-8333-333333333333";

describe("CreatePostInput", () => {
  it("always targets the current group first, without duplicates", () => {
    const p = CreatePostInput.parse({
      groupId: g1,
      body: " hi ",
      targets: [g2, g1],
    });
    expect(p.targets).toEqual([g1, g2]);
    expect(p.body).toBe("hi");
    expect(p.kind).toBe("post");
  });

  it("keeps place and tags only for a status", () => {
    const post = CreatePostInput.parse({
      groupId: g1,
      body: "x",
      place: "Lake",
      tags: [u1],
    });
    expect(post.place).toBeUndefined();
    expect(post.tags).toEqual([]);
    const status = CreatePostInput.parse({
      groupId: g1,
      kind: "status",
      body: "x",
      place: " Lake ",
      tags: [u1, u1],
    });
    expect(status.place).toBe("Lake");
    expect(status.tags).toEqual([u1]);
  });

  it("rejects empty bodies and bad ids", () => {
    expect(
      CreatePostInput.safeParse({ groupId: g1, body: "   " }).success,
    ).toBe(false);
    expect(
      CreatePostInput.safeParse({ groupId: "nope", body: "x" }).success,
    ).toBe(false);
    expect(
      CreatePostInput.safeParse({ groupId: g1, body: "x", targets: ["bad"] })
        .success,
    ).toBe(false);
  });
});

describe("AddCommentInput", () => {
  it("treats an empty parent as a top-level comment", () => {
    expect(
      AddCommentInput.parse({
        groupId: g1,
        postId: g2,
        parentId: "",
        body: "a",
      }).parentId,
    ).toBeNull();
    expect(
      AddCommentInput.parse({
        groupId: g1,
        postId: g2,
        parentId: u1,
        body: "a",
      }).parentId,
    ).toBe(u1);
    expect(
      AddCommentInput.safeParse({ groupId: g1, postId: g2, body: " " }).success,
    ).toBe(false);
  });
});

describe("cursor", () => {
  it("round-trips and rejects junk", () => {
    const c = { createdAt: "2026-12-10T10:00:00.123+00:00", id: g1 };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
    expect(decodeCursor("garbage")).toBeNull();
    expect(decodeCursor(undefined)).toBeNull();
  });
});

describe("threadComments", () => {
  it("nests two levels and flattens deeper replies", () => {
    const tree = threadComments([
      { id: "a", parentId: null },
      { id: "b", parentId: "a" },
      { id: "c", parentId: "b" },
      { id: "d", parentId: null },
      { id: "e", parentId: "missing" },
    ]);
    expect(tree.map((t) => t.id)).toEqual(["a", "d", "e"]);
    expect(tree[0].replies.map((r) => r.id)).toEqual(["b", "c"]);
  });
});
