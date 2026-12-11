import { beforeAll, describe, expect, it } from "vitest";

import {
  admin,
  clientFor,
  createActor,
  createGroup,
  createWorld,
  removeMember,
  type World,
} from "./fixtures";

const ids = (rows: { id: string }[] | null) => (rows ?? []).map((r) => r.id);

async function groupRow(id: string) {
  const { data } = await admin()
    .from("groups")
    .select("*")
    .eq("id", id)
    .single();
  return data!;
}

describe("groups isolation", () => {
  let w: World;

  beforeAll(async () => {
    w = await createWorld();
  });

  it("members read only their own groups", async () => {
    const { data } = await clientFor(w.memberA).from("groups").select("id");
    expect(ids(data)).toEqual([w.groupA]);
  });

  it("a member of both groups reads both", async () => {
    const { data } = await clientFor(w.both).from("groups").select("id");
    expect(ids(data).sort()).toEqual([w.groupA, w.groupB].sort());
  });

  it("outsider and anon read nothing", async () => {
    for (const actor of [w.outsider, w.anon]) {
      const { data } = await clientFor(actor).from("groups").select("id");
      expect(data ?? []).toHaveLength(0);
    }
  });

  it("a signed-in user creates a group and becomes its owner", async () => {
    const creator = await createActor("creator");
    const { data, error } = await clientFor(creator)
      .from("groups")
      .insert({ name: "New family" })
      .select("id, owner_id")
      .single();
    expect(error).toBeNull();
    expect(data!.owner_id).toBe(creator.id);

    const { data: roster } = await clientFor(creator)
      .from("group_members")
      .select("user_id, role")
      .eq("group_id", data!.id);
    expect(roster).toEqual([{ user_id: creator.id, role: "owner" }]);
  });

  it("cannot create a group owned by someone else", async () => {
    const { error } = await clientFor(w.memberA)
      .from("groups")
      .insert({ name: "Fake", owner_id: w.ownerB.id });
    expect(error).not.toBeNull();
  });

  it("cannot set plan or limits on insert", async () => {
    const { error } = await clientFor(w.memberA)
      .from("groups")
      .insert({ name: "Free stuff", plan: "paid", member_limit: 1000 });
    expect(error).not.toBeNull();
  });

  it("anon cannot create a group", async () => {
    const { error } = await clientFor(w.anon)
      .from("groups")
      .insert({ name: "Anon group" });
    expect(error).not.toBeNull();
  });

  it("admins rename their group", async () => {
    const { error } = await clientFor(w.adminA)
      .from("groups")
      .update({ name: "Group A renamed" })
      .eq("id", w.groupA);
    expect(error).toBeNull();
    expect((await groupRow(w.groupA)).name).toBe("Group A renamed");
  });

  it("plain members cannot rename", async () => {
    await clientFor(w.memberA)
      .from("groups")
      .update({ name: "Hijacked" })
      .eq("id", w.groupA);
    expect((await groupRow(w.groupA)).name).not.toBe("Hijacked");
  });

  it("an admin of A cannot rename B", async () => {
    await clientFor(w.ownerA)
      .from("groups")
      .update({ name: "Hijacked" })
      .eq("id", w.groupB);
    expect((await groupRow(w.groupB)).name).toBe("Group B");
  });

  it("nobody can change owner, plan or limits through the API", async () => {
    for (const patch of [
      { owner_id: w.adminA.id },
      { plan: "paid" },
      { storage_limit_bytes: 10 ** 12 },
      { member_limit: 1000 },
    ]) {
      const { error } = await clientFor(w.ownerA)
        .from("groups")
        .update(patch)
        .eq("id", w.groupA);
      expect(error).not.toBeNull();
    }
    const row = await groupRow(w.groupA);
    expect(row.owner_id).toBe(w.ownerA.id);
    expect(row.plan).toBe("free");
  });

  it("only the owner deletes a group", async () => {
    const owner = await createActor("deleter");
    const gid = await createGroup(owner, "Short-lived");
    const { error: addError } = await admin()
      .from("group_members")
      .insert({ group_id: gid, user_id: w.adminA.id, role: "admin" });
    expect(addError).toBeNull();

    await clientFor(w.adminA).from("groups").delete().eq("id", gid);
    expect(await groupRow(gid)).toBeTruthy();

    await clientFor(w.ownerB).from("groups").delete().eq("id", gid);
    expect(await groupRow(gid)).toBeTruthy();

    const { error } = await clientFor(owner)
      .from("groups")
      .delete()
      .eq("id", gid);
    expect(error).toBeNull();
    const { data } = await admin().from("groups").select("id").eq("id", gid);
    expect(data).toHaveLength(0);
  });

  it("removed members lose access immediately", async () => {
    const { data: before } = await clientFor(w.formerA)
      .from("groups")
      .select("id");
    expect(ids(before)).toEqual([w.groupA]);

    await removeMember(w.groupA, w.formerA.id);
    const { data } = await clientFor(w.formerA).from("groups").select("id");
    expect(data ?? []).toHaveLength(0);
  });
});
