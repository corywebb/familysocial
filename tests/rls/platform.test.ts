import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import {
  admin,
  clientFor,
  createWorld,
  removeMember,
  seedRow,
  type World,
} from "./fixtures";

// Storage, search, notifications, push subscriptions, billing, reactions privacy.
describe("platform isolation", () => {
  let w: World;
  let pathA: string;
  let pathB: string;

  beforeAll(async () => {
    w = await createWorld();
    pathA = `${w.groupA}/${randomUUID()}/a.txt`;
    pathB = `${w.groupB}/${randomUUID()}/b.txt`;
    await admin()
      .storage.from("media")
      .upload(pathA, "a", { contentType: "image/png" });
    await admin()
      .storage.from("media")
      .upload(pathB, "b", { contentType: "image/png" });
    for (const [g, author, word] of [
      [w.groupA, w.memberA.id, "pancakes"],
      [w.groupB, w.ownerB.id, "pancakes"],
    ] as const) {
      await seedRow("posts", {
        group_id: g,
        author_id: author,
        body: `Sunday ${word} at grandma's`,
      });
    }
    await seedRow("group_subscriptions", {
      group_id: w.groupA,
      status: "active",
    });
  });

  describe("media storage", () => {
    it("members download their group's files, not another group's", async () => {
      const c = clientFor(w.memberA).storage.from("media");
      expect((await c.download(pathA)).error).toBeNull();
      expect((await c.download(pathB)).error).not.toBeNull();
      expect((await c.createSignedUrl(pathB, 60)).error).not.toBeNull();
    });

    it("members can't list another group's folder", async () => {
      const { data } = await clientFor(w.memberA)
        .storage.from("media")
        .list(w.groupB);
      expect(data ?? []).toHaveLength(0);
    });

    it("members upload only into their own group's folder", async () => {
      const c = clientFor(w.memberA).storage.from("media");
      const ok = await c.upload(`${w.groupA}/${randomUUID()}/x.png`, "x", {
        contentType: "image/png",
      });
      expect(ok.error).toBeNull();
      const bad = await c.upload(`${w.groupB}/${randomUUID()}/x.png`, "x", {
        contentType: "image/png",
      });
      expect(bad.error).not.toBeNull();
      const odd = await c.upload(`not-a-group/x.png`, "x", {
        contentType: "image/png",
      });
      expect(odd.error).not.toBeNull();
    });

    it("outsider and anon get nothing", async () => {
      for (const actor of [w.outsider, w.anon]) {
        expect(
          (await clientFor(actor).storage.from("media").download(pathA)).error,
        ).not.toBeNull();
      }
    });

    it("plain members can't delete others' files; removed members lose access", async () => {
      await clientFor(w.both).storage.from("media").remove([pathA]);
      expect(
        (await admin().storage.from("media").download(pathA)).error,
      ).toBeNull();

      await removeMember(w.groupA, w.formerA.id);
      expect(
        (await clientFor(w.formerA).storage.from("media").download(pathA))
          .error,
      ).not.toBeNull();
    });

    it("storage usage is visible only for your own groups", async () => {
      await seedRow("media", {
        group_id: w.groupB,
        uploader_id: w.ownerB.id,
        kind: "image",
        storage_path: `${w.groupB}/${randomUUID()}/b.jpg`,
        bytes: 1234,
      });
      const { data } = await clientFor(w.memberA)
        .from("group_storage_usage")
        .select("group_id");
      expect((data ?? []).map((r) => r.group_id)).not.toContain(w.groupB);
    });
  });

  describe("search_content", () => {
    it("finds only the caller's groups even when asked for others", async () => {
      const { data, error } = await clientFor(w.memberA).rpc("search_content", {
        p_group_ids: [w.groupA, w.groupB],
        p_query: "pancakes",
      });
      expect(error).toBeNull();
      expect(new Set((data ?? []).map((r) => r.group_id))).toEqual(
        new Set([w.groupA]),
      );
    });

    it("outsiders find nothing; anon can't call it", async () => {
      const { data } = await clientFor(w.outsider).rpc("search_content", {
        p_group_ids: [w.groupA],
        p_query: "pancakes",
      });
      expect(data ?? []).toHaveLength(0);
      const { error } = await clientFor(w.anon).rpc("search_content", {
        p_group_ids: [w.groupA],
        p_query: "pancakes",
      });
      expect(error).not.toBeNull();
    });
  });

  describe("notifications", () => {
    it("members notify fellow members, as themselves, within the group", async () => {
      const c = clientFor(w.memberA);
      expect(
        (
          await c.from("notifications").insert({
            user_id: w.ownerA.id,
            group_id: w.groupA,
            type: "new_post",
          })
        ).error,
      ).toBeNull();
      // Recipient not in the group
      expect(
        (
          await c.from("notifications").insert({
            user_id: w.ownerB.id,
            group_id: w.groupA,
            type: "new_post",
          })
        ).error,
      ).not.toBeNull();
      // Caller not in the group
      expect(
        (
          await c.from("notifications").insert({
            user_id: w.ownerB.id,
            group_id: w.groupB,
            type: "new_post",
          })
        ).error,
      ).not.toBeNull();
      // Impersonating the actor
      expect(
        (
          await c.from("notifications").insert({
            user_id: w.ownerA.id,
            group_id: w.groupA,
            type: "new_post",
            actor_id: w.adminA.id,
          })
        ).error,
      ).not.toBeNull();
    });

    it("users read only their own notifications", async () => {
      const { data: mine } = await clientFor(w.ownerA)
        .from("notifications")
        .select("user_id");
      expect((mine ?? []).length).toBeGreaterThan(0);
      expect((mine ?? []).every((r) => r.user_id === w.ownerA.id)).toBe(true);
      const { data: theirs } = await clientFor(w.memberA)
        .from("notifications")
        .select("id");
      expect(theirs ?? []).toHaveLength(0);
    });

    it("only read_at is updatable", async () => {
      const { error } = await clientFor(w.ownerA)
        .from("notifications")
        .update({ push_sent_at: new Date().toISOString() })
        .eq("user_id", w.ownerA.id);
      expect(error).not.toBeNull();
    });
  });

  describe("push subscriptions", () => {
    it("are private to their owner", async () => {
      const endpoint = `https://push.example.test/${randomUUID()}`;
      expect(
        (
          await clientFor(w.memberA)
            .from("push_subscriptions")
            .insert({ endpoint, p256dh: "k", auth: "a" })
        ).error,
      ).toBeNull();
      const { data } = await clientFor(w.ownerA)
        .from("push_subscriptions")
        .select("endpoint");
      expect((data ?? []).map((r) => r.endpoint)).not.toContain(endpoint);
    });
  });

  describe("billing", () => {
    it("only the owner reads billing; members never do; nobody writes it", async () => {
      expect(
        (
          await clientFor(w.ownerA)
            .from("group_subscriptions")
            .select("group_id")
        ).data,
      ).toHaveLength(1);
      for (const actor of [w.adminA, w.memberA, w.ownerB]) {
        expect(
          (
            await clientFor(actor)
              .from("group_subscriptions")
              .select("group_id")
          ).data ?? [],
        ).toHaveLength(0);
      }
      const { error } = await clientFor(w.ownerA)
        .from("group_subscriptions")
        .update({ status: "active" })
        .eq("group_id", w.groupA);
      expect(error).not.toBeNull();
    });
  });

  describe("reactions privacy", () => {
    it("members see only their own reactions, so nobody can count likes", async () => {
      const post = await seedRow("posts", {
        group_id: w.groupA,
        author_id: w.ownerA.id,
        body: "hi",
      });
      await seedRow("reactions", {
        group_id: w.groupA,
        user_id: w.adminA.id,
        emoji: "❤️",
        post_id: post.id,
      });
      const { data } = await clientFor(w.ownerA)
        .from("reactions")
        .select("id")
        .eq("post_id", post.id);
      expect(data ?? []).toHaveLength(0);
    });
  });
});

describe("complete_media_upload", () => {
  it("only the uploader completes, and size comes from the stored object", async () => {
    const w = await createWorld();
    const path = `${w.groupA}/${randomUUID()}/p.png`;
    const media = await seedRow("media", {
      group_id: w.groupA,
      uploader_id: w.memberA.id,
      kind: "image",
      storage_path: path,
      bytes: 999999999,
    });
    const early = await clientFor(w.memberA).rpc("complete_media_upload", {
      p_media_id: media.id,
    });
    expect(early.error?.message).toBe("not_uploaded");
    await clientFor(w.memberA)
      .storage.from("media")
      .upload(path, "12345", { contentType: "image/png" });
    const other = await clientFor(w.ownerA).rpc("complete_media_upload", {
      p_media_id: media.id,
    });
    expect(other.error).not.toBeNull();
    const { data, error } = await clientFor(w.memberA).rpc(
      "complete_media_upload",
      { p_media_id: media.id },
    );
    expect(error).toBeNull();
    expect(data![0]).toEqual({ status: "ready", bytes: 5 });
  });
});
