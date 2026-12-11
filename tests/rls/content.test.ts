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

// Cross-group isolation for the shared content tables (rls-tests skill).
// One world; rows seeded with the admin client in groups A and B.

type Seeded = Record<string, { a: string; b: string }>;

const soon = () => new Date(Date.now() + 86_400_000).toISOString();

async function rowExists(table: string, column: string, value: string) {
  const { data } = await admin()
    .from(table as "posts")
    .select("*")
    .eq(column as "id", value);
  return (data ?? []).length > 0;
}

describe("content isolation", () => {
  let w: World;
  const s: Seeded = {};

  beforeAll(async () => {
    w = await createWorld();
    for (const [g, author, key] of [
      [w.groupA, w.memberA.id, "a"],
      [w.groupB, w.ownerB.id, "b"],
    ] as const) {
      const event = await seedRow("events", {
        group_id: g,
        created_by: author,
        title: `Event ${key}`,
        starts_at: soon(),
      });
      const { data: album } = await admin()
        .from("albums")
        .select("id")
        .eq("event_id", event.id)
        .single();
      const post = await seedRow("posts", {
        group_id: g,
        author_id: author,
        body: `Post ${key}`,
      });
      const media = await seedRow("media", {
        group_id: g,
        uploader_id: author,
        kind: "image",
        storage_path: `${g}/${randomUUID()}/a.jpg`,
      });
      const discussion = await seedRow("discussions", {
        group_id: g,
        created_by: author,
        title: `Topic ${key}`,
      });
      const comment = await seedRow("comments", {
        group_id: g,
        author_id: author,
        post_id: post.id,
        body: `Comment ${key}`,
      });
      const reaction = await seedRow("reactions", {
        group_id: g,
        user_id: author,
        emoji: "❤️",
        post_id: post.id,
      });
      await seedRow("event_rsvps", {
        group_id: g,
        event_id: event.id,
        user_id: author,
        status: "going",
      });
      await seedRow("post_tags", {
        group_id: g,
        post_id: post.id,
        user_id: author,
      });
      const set = (k: string, v: string) => {
        s[k] ??= { a: "", b: "" };
        s[k][key] = v;
      };
      set("events", event.id);
      set("albums", album!.id);
      set("posts", post.id);
      set("media", media.id);
      set("discussions", discussion.id);
      set("comments", comment.id);
      set("reactions", reaction.id);
    }
  });

  const idTables = [
    "events",
    "albums",
    "posts",
    "media",
    "discussions",
    "comments",
    "reactions",
  ] as const;
  const keyedTables = {
    event_rsvps: "event_id",
    post_tags: "post_id",
  } as const;

  it("an event automatically gets its album, in the same group", async () => {
    const { data } = await admin()
      .from("albums")
      .select("group_id, title")
      .eq("id", s.albums.a)
      .single();
    expect(data).toEqual({ group_id: w.groupA, title: "Event a" });
  });

  it.each(idTables)("%s: members read only their own group", async (table) => {
    const { data } = await clientFor(w.memberA).from(table).select("id");
    const ids = (data ?? []).map((r) => r.id);
    expect(ids).toContain(s[table].a);
    expect(ids).not.toContain(s[table].b);
  });

  it.each(Object.entries(keyedTables))(
    "%s: members read only their own group",
    async (table, col) => {
      const { data } = await clientFor(w.memberA)
        .from(table as "post_tags")
        .select("group_id");
      expect(new Set((data ?? []).map((r) => r.group_id))).toEqual(
        new Set([w.groupA]),
      );
      void col;
    },
  );

  it.each([...idTables, ...Object.keys(keyedTables), "discussion_follows"])(
    "%s: outsider and anon read nothing",
    async (table) => {
      for (const actor of [w.outsider, w.anon]) {
        const { data } = await clientFor(actor)
          .from(table as "posts")
          .select("group_id");
        expect(data ?? []).toHaveLength(0);
      }
    },
  );

  it("a member of both groups reads both", async () => {
    const { data } = await clientFor(w.both).from("posts").select("id");
    expect((data ?? []).map((r) => r.id).sort()).toEqual(
      [s.posts.a, s.posts.b].sort(),
    );
  });

  it("members create posts, events, topics and comments in their group", async () => {
    const c = clientFor(w.memberA);
    expect(
      (await c.from("posts").insert({ group_id: w.groupA, body: "hi" })).error,
    ).toBeNull();
    expect(
      (
        await c
          .from("events")
          .insert({ group_id: w.groupA, title: "Picnic", starts_at: soon() })
      ).error,
    ).toBeNull();
    expect(
      (
        await c
          .from("discussions")
          .insert({ group_id: w.groupA, title: "Gifts" })
      ).error,
    ).toBeNull();
    expect(
      (
        await c
          .from("comments")
          .insert({ group_id: w.groupA, post_id: s.posts.a, body: "nice" })
      ).error,
    ).toBeNull();
  });

  it("nobody can write into another group", async () => {
    const c = clientFor(w.memberA);
    const attempts = [
      c.from("posts").insert({ group_id: w.groupB, body: "sneaky" }),
      c
        .from("events")
        .insert({ group_id: w.groupB, title: "x", starts_at: soon() }),
      c.from("albums").insert({ group_id: w.groupB, title: "x" }),
      c.from("media").insert({
        group_id: w.groupB,
        kind: "image",
        storage_path: `${w.groupB}/${randomUUID()}/x.jpg`,
      }),
      c.from("discussions").insert({ group_id: w.groupB, title: "x" }),
      c
        .from("comments")
        .insert({ group_id: w.groupB, post_id: s.posts.b, body: "x" }),
      c
        .from("reactions")
        .insert({ group_id: w.groupB, emoji: "👍", post_id: s.posts.b }),
      c
        .from("event_rsvps")
        .insert({ group_id: w.groupB, event_id: s.events.b, status: "going" }),
      c
        .from("discussion_follows")
        .insert({ group_id: w.groupB, discussion_id: s.discussions.b }),
    ];
    for (const { error } of await Promise.all(attempts))
      expect(error).not.toBeNull();
  });

  it("nobody can impersonate an author", async () => {
    const c = clientFor(w.memberA);
    const attempts = [
      c
        .from("posts")
        .insert({ group_id: w.groupA, body: "x", author_id: w.ownerA.id }),
      c
        .from("comments")
        .insert({
          group_id: w.groupA,
          post_id: s.posts.a,
          body: "x",
          author_id: w.ownerA.id,
        }),
      c
        .from("reactions")
        .insert({
          group_id: w.groupA,
          emoji: "👍",
          post_id: s.posts.a,
          user_id: w.ownerA.id,
        }),
      c
        .from("event_rsvps")
        .insert({
          group_id: w.groupA,
          event_id: s.events.a,
          status: "no",
          user_id: w.ownerA.id,
        }),
      c
        .from("events")
        .insert({
          group_id: w.groupA,
          title: "x",
          starts_at: soon(),
          created_by: w.ownerA.id,
        }),
    ];
    for (const { error } of await Promise.all(attempts))
      expect(error).not.toBeNull();
  });

  it("children can't point at a parent in another group", async () => {
    const c = clientFor(w.both); // member of both, so only the same-group trigger can stop it
    const attempts = [
      c
        .from("comments")
        .insert({ group_id: w.groupA, post_id: s.posts.b, body: "x" }),
      c
        .from("comments")
        .insert({
          group_id: w.groupA,
          discussion_id: s.discussions.b,
          body: "x",
        }),
      c.from("comments").insert({
        group_id: w.groupA,
        post_id: s.posts.a,
        parent_id: s.comments.b,
        body: "x",
      }),
      c
        .from("reactions")
        .insert({ group_id: w.groupA, emoji: "👍", post_id: s.posts.b }),
      c
        .from("event_rsvps")
        .insert({ group_id: w.groupA, event_id: s.events.b, status: "going" }),
      c
        .from("posts")
        .insert({ group_id: w.groupA, body: "x", event_id: s.events.b }),
      c.from("media").insert({
        group_id: w.groupA,
        kind: "image",
        storage_path: `${w.groupA}/${randomUUID()}/x.jpg`,
        album_id: s.albums.b,
      }),
      c
        .from("discussions")
        .insert({ group_id: w.groupA, title: "x", event_id: s.events.b }),
      c
        .from("post_tags")
        .insert({ group_id: w.groupA, post_id: s.posts.b, user_id: w.both.id }),
    ];
    for (const { error } of await Promise.all(attempts))
      expect(error).not.toBeNull();
  });

  it("media paths must start with the row's group", async () => {
    const { error } = await clientFor(w.memberA)
      .from("media")
      .insert({
        group_id: w.groupA,
        kind: "image",
        storage_path: `${w.groupB}/x/y.jpg`,
      });
    expect(error).not.toBeNull();
  });

  it("a reply must be on the same subject as its parent", async () => {
    const { error } = await clientFor(w.memberA).from("comments").insert({
      group_id: w.groupA,
      discussion_id: s.discussions.a,
      parent_id: s.comments.a, // parent is on a post
      body: "x",
    });
    expect(error).not.toBeNull();
  });

  it("only group members can be tagged", async () => {
    const { data: post } = await clientFor(w.memberA)
      .from("posts")
      .insert({ group_id: w.groupA, kind: "status", body: "at the lake" })
      .select("id")
      .single();
    const { error } = await clientFor(w.memberA)
      .from("post_tags")
      .insert({
        group_id: w.groupA,
        post_id: post!.id,
        user_id: w.outsider.id,
      });
    expect(error).not.toBeNull();
    const { error: ok } = await clientFor(w.memberA)
      .from("post_tags")
      .insert({ group_id: w.groupA, post_id: post!.id, user_id: w.ownerA.id });
    expect(ok).toBeNull();
  });

  it("rows can't move to another group", async () => {
    const { error } = await clientFor(w.memberA)
      .from("posts")
      .update({ group_id: w.groupB } as never)
      .eq("id", s.posts.a);
    expect(error).not.toBeNull();
  });

  it("members can't edit other people's posts or comments; admins can't either", async () => {
    for (const actor of [w.both, w.ownerA]) {
      await clientFor(actor)
        .from("posts")
        .update({ body: "edited" })
        .eq("id", s.posts.a);
      await clientFor(actor)
        .from("comments")
        .update({ body: "edited" })
        .eq("id", s.comments.a);
    }
    const { data } = await admin()
      .from("posts")
      .select("body")
      .eq("id", s.posts.a)
      .single();
    expect(data!.body).toBe("Post a");
  });

  it("server-only columns can't be written by members", async () => {
    const c = clientFor(w.memberA);
    const attempts = [
      c
        .from("posts")
        .update({ link_preview: { title: "fake" } })
        .eq("id", s.posts.a),
      c
        .from("events")
        .update({ photo_prompt_sent_at: new Date().toISOString() })
        .eq("id", s.events.a),
      c.from("media").update({ status: "ready" }).eq("id", s.media.a),
      c
        .from("discussions")
        .update({ last_activity_at: new Date().toISOString() })
        .eq("id", s.discussions.a),
    ];
    for (const { error } of await Promise.all(attempts))
      expect(error).not.toBeNull();
  });

  it("only admins pin topics; the creator can resolve", async () => {
    const { error } = await clientFor(w.memberA)
      .from("discussions")
      .update({ pinned: true })
      .eq("id", s.discussions.a);
    expect(error).not.toBeNull();
    expect(
      (
        await clientFor(w.memberA)
          .from("discussions")
          .update({ resolved_at: new Date().toISOString() })
          .eq("id", s.discussions.a)
      ).error,
    ).toBeNull();
    expect(
      (
        await clientFor(w.adminA)
          .from("discussions")
          .update({ pinned: true })
          .eq("id", s.discussions.a)
      ).error,
    ).toBeNull();
  });

  it("a discussion reply bumps activity and follows the topic", async () => {
    const before = (
      await admin()
        .from("discussions")
        .select("last_activity_at")
        .eq("id", s.discussions.a)
        .single()
    ).data!.last_activity_at;
    await clientFor(w.both)
      .from("comments")
      .insert({
        group_id: w.groupA,
        discussion_id: s.discussions.a,
        body: "agreed",
      });
    const after = (
      await admin()
        .from("discussions")
        .select("last_activity_at")
        .eq("id", s.discussions.a)
        .single()
    ).data!.last_activity_at;
    expect(new Date(after).getTime()).toBeGreaterThan(
      new Date(before).getTime(),
    );

    const { data: mine } = await clientFor(w.both)
      .from("discussion_follows")
      .select("discussion_id");
    expect((mine ?? []).map((r) => r.discussion_id)).toContain(s.discussions.a);
    const { data: theirs } = await clientFor(w.memberA)
      .from("discussion_follows")
      .select("user_id")
      .eq("discussion_id", s.discussions.a);
    expect((theirs ?? []).every((r) => r.user_id === w.memberA.id)).toBe(true);
  });

  it("members can't change someone else's RSVP or reaction", async () => {
    await clientFor(w.both)
      .from("event_rsvps")
      .update({ status: "no" })
      .eq("event_id", s.events.a);
    const { data } = await admin()
      .from("event_rsvps")
      .select("status")
      .eq("event_id", s.events.a)
      .eq("user_id", w.memberA.id)
      .single();
    expect(data!.status).toBe("going");
    await clientFor(w.both).from("reactions").delete().eq("id", s.reactions.a);
    expect(await rowExists("reactions", "id", s.reactions.a)).toBe(true);
  });

  it("plain members can't delete others' content; admins can, only in their group", async () => {
    await clientFor(w.both).from("posts").delete().eq("id", s.posts.a);
    expect(await rowExists("posts", "id", s.posts.a)).toBe(true);

    await clientFor(w.ownerA)
      .from("discussions")
      .delete()
      .eq("id", s.discussions.b);
    expect(await rowExists("discussions", "id", s.discussions.b)).toBe(true);

    const extra = await seedRow("posts", {
      group_id: w.groupA,
      author_id: w.memberA.id,
      body: "bye",
    });
    const { error } = await clientFor(w.adminA)
      .from("posts")
      .delete()
      .eq("id", extra.id);
    expect(error).toBeNull();
    expect(await rowExists("posts", "id", extra.id)).toBe(false);
  });

  it("removed members lose access to all content immediately", async () => {
    await removeMember(w.groupA, w.formerA.id);
    for (const table of [
      ...idTables,
      "event_rsvps",
      "post_tags",
      "discussion_follows",
    ]) {
      const { data } = await clientFor(w.formerA)
        .from(table as "posts")
        .select("group_id");
      expect(data ?? [], table).toHaveLength(0);
    }
  });
});
