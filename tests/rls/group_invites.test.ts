import { randomBytes } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import {
  admin,
  clientFor,
  createActor,
  createWorld,
  hashToken,
  removeMember,
  seedInvite,
  type World,
} from "./fixtures";

const ids = (rows: { id: string }[] | null) => (rows ?? []).map((r) => r.id);

async function inviteRow(id: string) {
  const { data } = await admin()
    .from("group_invites")
    .select("*")
    .eq("id", id)
    .single();
  return data!;
}

async function isMember(groupId: string, userId: string) {
  const { data } = await admin()
    .from("group_members")
    .select("role")
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .maybeSingle();
  return data;
}

const newHash = () => hashToken(randomBytes(32).toString("base64url"));

describe("group_invites isolation", () => {
  let w: World;
  let inviteA: { id: string; token: string };
  let inviteB: { id: string; token: string };

  beforeAll(async () => {
    w = await createWorld();
    inviteA = await seedInvite(w.groupA, w.ownerA.id);
    inviteB = await seedInvite(w.groupB, w.ownerB.id);
  });

  it("admins read their group's invites only", async () => {
    for (const actor of [w.ownerA, w.adminA]) {
      const { data } = await clientFor(actor)
        .from("group_invites")
        .select("id");
      expect(ids(data)).toEqual([inviteA.id]);
    }
  });

  it("plain members, outsiders and anon read no invites", async () => {
    for (const actor of [w.memberA, w.both, w.outsider, w.anon]) {
      const { data } = await clientFor(actor)
        .from("group_invites")
        .select("id");
      expect(data ?? []).toHaveLength(0);
    }
  });

  it("admins create invites for their own group, as themselves", async () => {
    const { error } = await clientFor(w.adminA)
      .from("group_invites")
      .insert({ group_id: w.groupA, token_hash: newHash() });
    expect(error).toBeNull();
  });

  it("members cannot create invites", async () => {
    const { error } = await clientFor(w.memberA)
      .from("group_invites")
      .insert({ group_id: w.groupA, token_hash: newHash() });
    expect(error).not.toBeNull();
  });

  it("an admin of A cannot create invites for B", async () => {
    const { error } = await clientFor(w.ownerA)
      .from("group_invites")
      .insert({ group_id: w.groupB, token_hash: newHash() });
    expect(error).not.toBeNull();
  });

  it("cannot create an invite in someone else's name or with a preset use count", async () => {
    const { error: impersonate } = await clientFor(w.adminA)
      .from("group_invites")
      .insert({
        group_id: w.groupA,
        token_hash: newHash(),
        created_by: w.ownerA.id,
      });
    expect(impersonate).not.toBeNull();

    const { error: preset } = await clientFor(w.adminA)
      .from("group_invites")
      .insert({ group_id: w.groupA, token_hash: newHash(), use_count: -5 });
    expect(preset).not.toBeNull();
  });

  it("cannot create an owner invite", async () => {
    const { error } = await clientFor(w.ownerA)
      .from("group_invites")
      .insert({ group_id: w.groupA, token_hash: newHash(), role: "owner" });
    expect(error).not.toBeNull();
  });

  it("an admin of A cannot revoke B's invites", async () => {
    await clientFor(w.ownerA)
      .from("group_invites")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", inviteB.id);
    expect((await inviteRow(inviteB.id)).revoked_at).toBeNull();
  });

  it("members cannot revoke; only revoked_at is updatable", async () => {
    const { id } = await seedInvite(w.groupA, w.ownerA.id);
    await clientFor(w.memberA)
      .from("group_invites")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id);
    expect((await inviteRow(id)).revoked_at).toBeNull();

    const { error } = await clientFor(w.ownerA)
      .from("group_invites")
      .update({ group_id: w.groupB })
      .eq("id", id);
    expect(error).not.toBeNull();

    const { error: countError } = await clientFor(w.ownerA)
      .from("group_invites")
      .update({ use_count: 0, expires_at: "2999-01-01T00:00:00Z" })
      .eq("id", id);
    expect(countError).not.toBeNull();
  });

  it("removed admins lose access to invites immediately", async () => {
    const formerAdmin = await createActor("formerAdmin");
    await admin()
      .from("group_members")
      .insert({ group_id: w.groupA, user_id: formerAdmin.id, role: "admin" });
    const { data: before } = await clientFor(formerAdmin)
      .from("group_invites")
      .select("id");
    expect(before!.length).toBeGreaterThan(0);

    await removeMember(w.groupA, formerAdmin.id);
    const { data } = await clientFor(formerAdmin)
      .from("group_invites")
      .select("id");
    expect(data ?? []).toHaveLength(0);
  });
});

describe("accept_invite and invite_preview", () => {
  let w: World;

  beforeAll(async () => {
    w = await createWorld();
  });

  it("a valid token adds the caller with the invite's role and counts the use", async () => {
    const joiner = await createActor("joiner");
    const { token, id } = await seedInvite(w.groupA, w.ownerA.id);

    const { data, error } = await clientFor(joiner).rpc("accept_invite", {
      p_token: token,
    });
    expect(error).toBeNull();
    expect(data).toBe(w.groupA);
    expect((await isMember(w.groupA, joiner.id))!.role).toBe("member");
    expect((await inviteRow(id)).use_count).toBe(1);

    // Joining again is a no-op and doesn't use the invite up.
    await clientFor(joiner).rpc("accept_invite", { p_token: token });
    expect((await inviteRow(id)).use_count).toBe(1);

    const { data: groups } = await clientFor(joiner)
      .from("groups")
      .select("id");
    expect(ids(groups)).toEqual([w.groupA]);
  });

  it("admin invites make admins", async () => {
    const joiner = await createActor("adminJoiner");
    const { token } = await seedInvite(w.groupA, w.ownerA.id, {
      role: "admin",
    });
    await clientFor(joiner).rpc("accept_invite", { p_token: token });
    expect((await isMember(w.groupA, joiner.id))!.role).toBe("admin");
  });

  it("anon cannot accept", async () => {
    const { token } = await seedInvite(w.groupA, w.ownerA.id);
    const { error } = await clientFor(w.anon).rpc("accept_invite", {
      p_token: token,
    });
    expect(error).not.toBeNull();
  });

  it("unknown, expired, revoked and used-up tokens fail", async () => {
    const joiner = await createActor("rejected");
    const expired = await seedInvite(w.groupA, w.ownerA.id, {
      expires_at: new Date(Date.now() - 1000).toISOString(),
    });
    const revoked = await seedInvite(w.groupA, w.ownerA.id, {
      revoked_at: new Date().toISOString(),
    });
    const usedUp = await seedInvite(w.groupA, w.ownerA.id, {
      max_uses: 1,
      use_count: 1,
    });

    for (const token of [
      "not-a-real-token",
      expired.token,
      revoked.token,
      usedUp.token,
    ]) {
      const { error } = await clientFor(joiner).rpc("accept_invite", {
        p_token: token,
      });
      expect(error?.message).toBe("invite_invalid");
    }
    expect(await isMember(w.groupA, joiner.id)).toBeNull();
  });

  it("a single-use invite works exactly once", async () => {
    const [first, second] = await Promise.all([
      createActor("first"),
      createActor("second"),
    ]);
    const { token } = await seedInvite(w.groupB, w.ownerB.id, { max_uses: 1 });

    expect(
      (await clientFor(first).rpc("accept_invite", { p_token: token })).error,
    ).toBeNull();
    expect(
      (await clientFor(second).rpc("accept_invite", { p_token: token })).error
        ?.message,
    ).toBe("invite_invalid");
    expect(await isMember(w.groupB, second.id)).toBeNull();
  });

  it("respects the group's member limit", async () => {
    const owner = await createActor("tinyOwner");
    const { data: group } = await admin()
      .from("groups")
      .insert({ name: "Tiny", owner_id: owner.id, member_limit: 1 })
      .select("id")
      .single();
    const { token } = await seedInvite(group!.id, owner.id);
    const joiner = await createActor("tooMany");

    const { error } = await clientFor(joiner).rpc("accept_invite", {
      p_token: token,
    });
    expect(error?.message).toBe("group_full");
  });

  it("an invite to A never grants access to B", async () => {
    const joiner = await createActor("onlyA");
    const { token } = await seedInvite(w.groupA, w.ownerA.id);
    await clientFor(joiner).rpc("accept_invite", { p_token: token });
    expect(await isMember(w.groupB, joiner.id)).toBeNull();
  });

  it("preview shows the group only for a valid token, to anyone holding it", async () => {
    const { token } = await seedInvite(w.groupA, w.ownerA.id);
    const { data } = await clientFor(w.anon).rpc("invite_preview", {
      p_token: token,
    });
    expect(data).toHaveLength(1);
    expect(data![0]).toMatchObject({
      status: "ok",
      group_id: w.groupA,
      inviter_name: "ownerA",
      already_member: false,
    });

    const { data: mine } = await clientFor(w.memberA).rpc("invite_preview", {
      p_token: token,
    });
    expect(mine![0].already_member).toBe(true);
  });

  it("preview reveals nothing for bad tokens", async () => {
    const revoked = await seedInvite(w.groupA, w.ownerA.id, {
      revoked_at: new Date().toISOString(),
    });
    const expired = await seedInvite(w.groupA, w.ownerA.id, {
      expires_at: new Date(Date.now() - 1000).toISOString(),
    });
    for (const [token, status] of [
      ["nope", "not_found"],
      [revoked.token, "revoked"],
      [expired.token, "expired"],
    ] as const) {
      const { data } = await clientFor(w.outsider).rpc("invite_preview", {
        p_token: token,
      });
      expect(data![0]).toMatchObject({
        status,
        group_id: null,
        group_name: null,
        inviter_name: null,
      });
    }
  });
});

describe("invite hardening", () => {
  let w: World;

  beforeAll(async () => {
    w = await createWorld();
  });

  it("an existing member with a dead token still gets invite_invalid", async () => {
    const revoked = await seedInvite(w.groupA, w.ownerA.id, {
      revoked_at: new Date().toISOString(),
    });
    const { error } = await clientFor(w.memberA).rpc("accept_invite", {
      p_token: revoked.token,
    });
    expect(error?.message).toBe("invite_invalid");
  });

  it("a turned-off link can't be turned back on", async () => {
    const { id } = await seedInvite(w.groupA, w.ownerA.id, {
      revoked_at: new Date().toISOString(),
    });
    const { error } = await clientFor(w.adminA)
      .from("group_invites")
      .update({ revoked_at: null })
      .eq("id", id);
    expect(error).not.toBeNull();
    expect((await inviteRow(id)).revoked_at).not.toBeNull();
  });

  it("links can't be made to last more than 90 days", async () => {
    const { error } = await clientFor(w.ownerA).from("group_invites").insert({
      group_id: w.groupA,
      token_hash: newHash(),
      expires_at: "2099-01-01T00:00:00Z",
    });
    expect(error).not.toBeNull();
  });
});
