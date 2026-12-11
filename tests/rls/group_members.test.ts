import { beforeEach, describe, expect, it } from "vitest";

import {
  addMember,
  admin,
  clientFor,
  createActor,
  createWorld,
  removeMember,
  type World,
} from "./fixtures";

async function membership(groupId: string, userId: string) {
  const { data } = await admin()
    .from("group_members")
    .select("*")
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .maybeSingle();
  return data;
}

// Fresh world per test: these cases change roles and remove people.
describe("group_members isolation", () => {
  let w: World;

  beforeEach(async () => {
    w = await createWorld();
  });

  it("members read their group's roster and nothing else", async () => {
    const { data } = await clientFor(w.memberA)
      .from("group_members")
      .select("group_id, user_id");
    expect(new Set(data!.map((r) => r.group_id))).toEqual(new Set([w.groupA]));
    expect(data!.map((r) => r.user_id).sort()).toEqual(
      [w.ownerA, w.adminA, w.memberA, w.both, w.formerA]
        .map((a) => a.id)
        .sort(),
    );
  });

  it("a member of both groups reads both rosters", async () => {
    const { data } = await clientFor(w.both)
      .from("group_members")
      .select("group_id");
    expect(new Set(data!.map((r) => r.group_id))).toEqual(
      new Set([w.groupA, w.groupB]),
    );
  });

  it("outsider and anon read nothing", async () => {
    for (const actor of [w.outsider, w.anon]) {
      const { data } = await clientFor(actor)
        .from("group_members")
        .select("user_id");
      expect(data ?? []).toHaveLength(0);
    }
  });

  it("nobody joins by inserting a row (only accept_invite adds members)", async () => {
    for (const [actor, group] of [
      [w.outsider, w.groupA],
      [w.memberA, w.groupB],
      [w.ownerA, w.groupA],
    ] as const) {
      const { error } = await clientFor(actor)
        .from("group_members")
        .insert({ group_id: group, user_id: w.outsider.id });
      expect(error).not.toBeNull();
    }
    expect(await membership(w.groupA, w.outsider.id)).toBeNull();
  });

  it("admins change a member's role", async () => {
    const { error } = await clientFor(w.adminA)
      .from("group_members")
      .update({ role: "admin" })
      .eq("group_id", w.groupA)
      .eq("user_id", w.memberA.id);
    expect(error).toBeNull();
    expect((await membership(w.groupA, w.memberA.id))!.role).toBe("admin");
  });

  it("members cannot promote themselves or others", async () => {
    for (const target of [w.memberA, w.both]) {
      const { error } = await clientFor(w.memberA)
        .from("group_members")
        .update({ role: "admin" })
        .eq("group_id", w.groupA)
        .eq("user_id", target.id);
      // Own row: the guard trigger raises. Others' rows: RLS hides them (no error, no change).
      if (target === w.memberA) expect(error).not.toBeNull();
      expect((await membership(w.groupA, target.id))!.role).toBe("member");
    }
  });

  it("nobody can make someone owner or demote the owner", async () => {
    const { error: promote } = await clientFor(w.ownerA)
      .from("group_members")
      .update({ role: "owner" })
      .eq("group_id", w.groupA)
      .eq("user_id", w.adminA.id);
    expect(promote).not.toBeNull();

    const { error: demote } = await clientFor(w.adminA)
      .from("group_members")
      .update({ role: "member" })
      .eq("group_id", w.groupA)
      .eq("user_id", w.ownerA.id);
    expect(demote).not.toBeNull();

    expect((await membership(w.groupA, w.ownerA.id))!.role).toBe("owner");
    expect((await membership(w.groupA, w.adminA.id))!.role).toBe("admin");
  });

  it("an admin of A cannot change roles in B", async () => {
    await clientFor(w.ownerA)
      .from("group_members")
      .update({ role: "admin" })
      .eq("group_id", w.groupB)
      .eq("user_id", w.both.id);
    expect((await membership(w.groupB, w.both.id))!.role).toBe("member");
  });

  it("members change their own notification settings, not others'", async () => {
    const { error } = await clientFor(w.memberA)
      .from("group_members")
      .update({ notify_level: "highlights", digest: false })
      .eq("group_id", w.groupA)
      .eq("user_id", w.memberA.id);
    expect(error).toBeNull();
    expect((await membership(w.groupA, w.memberA.id))!.notify_level).toBe(
      "highlights",
    );

    const { error: adminError } = await clientFor(w.adminA)
      .from("group_members")
      .update({ notify_level: "off" })
      .eq("group_id", w.groupA)
      .eq("user_id", w.memberA.id);
    expect(adminError).not.toBeNull();
    expect((await membership(w.groupA, w.memberA.id))!.notify_level).toBe(
      "highlights",
    );
  });

  it("membership rows cannot move to another group or user", async () => {
    const { error } = await clientFor(w.both)
      .from("group_members")
      .update({ group_id: w.groupB } as never)
      .eq("group_id", w.groupA)
      .eq("user_id", w.both.id);
    expect(error).not.toBeNull();
  });

  it("a member can leave", async () => {
    const { error } = await clientFor(w.memberA)
      .from("group_members")
      .delete()
      .eq("group_id", w.groupA)
      .eq("user_id", w.memberA.id);
    expect(error).toBeNull();
    expect(await membership(w.groupA, w.memberA.id)).toBeNull();
  });

  it("the owner cannot leave", async () => {
    await clientFor(w.ownerA)
      .from("group_members")
      .delete()
      .eq("group_id", w.groupA)
      .eq("user_id", w.ownerA.id);
    expect(await membership(w.groupA, w.ownerA.id)).not.toBeNull();
  });

  it("members cannot remove other members", async () => {
    await clientFor(w.memberA)
      .from("group_members")
      .delete()
      .eq("group_id", w.groupA)
      .eq("user_id", w.both.id);
    expect(await membership(w.groupA, w.both.id)).not.toBeNull();
  });

  it("admins remove members but not the owner", async () => {
    await clientFor(w.adminA)
      .from("group_members")
      .delete()
      .eq("group_id", w.groupA)
      .eq("user_id", w.ownerA.id);
    expect(await membership(w.groupA, w.ownerA.id)).not.toBeNull();

    const { error } = await clientFor(w.adminA)
      .from("group_members")
      .delete()
      .eq("group_id", w.groupA)
      .eq("user_id", w.memberA.id);
    expect(error).toBeNull();
    expect(await membership(w.groupA, w.memberA.id)).toBeNull();
  });

  it("an admin of A cannot remove members of B", async () => {
    await clientFor(w.ownerA)
      .from("group_members")
      .delete()
      .eq("group_id", w.groupB)
      .eq("user_id", w.both.id);
    expect(await membership(w.groupB, w.both.id)).not.toBeNull();
  });

  it("a group has exactly one owner", async () => {
    const extra = await createActor("extra");
    const { error } = await admin()
      .from("group_members")
      .insert({ group_id: w.groupA, user_id: extra.id, role: "owner" });
    expect(error).not.toBeNull();
    await addMember(w.groupA, extra.id);
  });

  it("removed members lose access to the roster immediately", async () => {
    await removeMember(w.groupA, w.formerA.id);
    const { data } = await clientFor(w.formerA)
      .from("group_members")
      .select("user_id");
    expect(data ?? []).toHaveLength(0);
  });
});

describe("ownership and admin powers", () => {
  it("groups.owner_id always matches the single owner membership", async () => {
    const { data: groups } = await admin()
      .from("groups")
      .select("id, owner_id");
    const { data: owners } = await admin()
      .from("group_members")
      .select("group_id, user_id")
      .eq("role", "owner");
    const ownerByGroup = new Map(owners!.map((o) => [o.group_id, o.user_id]));
    for (const g of groups!) expect(ownerByGroup.get(g.id)).toBe(g.owner_id);
  });

  // Deliberate (tech spec §5): admins manage everyone except the owner, other admins included.
  it("an admin can demote and remove another admin", async () => {
    const w = await createWorld();
    const other = await createActor("otherAdmin");
    await addMember(w.groupA, other.id, "admin");

    const { error } = await clientFor(w.adminA)
      .from("group_members")
      .update({ role: "member" })
      .eq("group_id", w.groupA)
      .eq("user_id", other.id);
    expect(error).toBeNull();
    expect((await membership(w.groupA, other.id))!.role).toBe("member");

    await clientFor(w.adminA)
      .from("group_members")
      .delete()
      .eq("group_id", w.groupA)
      .eq("user_id", other.id);
    expect(await membership(w.groupA, other.id)).toBeNull();
  });
});
