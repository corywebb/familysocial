import { beforeAll, describe, expect, it } from "vitest";

import {
  admin,
  clientFor,
  createWorld,
  removeMember,
  type World,
} from "./fixtures";

async function profile(id: string) {
  const { data } = await admin()
    .from("profiles")
    .select("*")
    .eq("id", id)
    .single();
  return data!;
}

describe("profiles isolation", () => {
  let w: World;

  beforeAll(async () => {
    w = await createWorld();
  });

  it("every new auth user gets a profile with their display name", async () => {
    expect((await profile(w.memberA.id)).display_name).toBe("memberA");
  });

  it("users read their own profile and those they share a group with", async () => {
    const { data } = await clientFor(w.memberA).from("profiles").select("id");
    expect(data!.map((r) => r.id).sort()).toEqual(
      [w.ownerA, w.adminA, w.memberA, w.both, w.formerA]
        .map((a) => a.id)
        .sort(),
    );
  });

  it("someone in both groups sees both groups' people", async () => {
    const { data } = await clientFor(w.both).from("profiles").select("id");
    const seen = new Set(data!.map((r) => r.id));
    expect(seen.has(w.ownerA.id)).toBe(true);
    expect(seen.has(w.ownerB.id)).toBe(true);
    expect(seen.has(w.outsider.id)).toBe(false);
  });

  it("sharing a contact doesn't leak across groups", async () => {
    // memberA and ownerB both know `both`, but not each other.
    const { data } = await clientFor(w.memberA)
      .from("profiles")
      .select("id")
      .eq("id", w.ownerB.id);
    expect(data).toHaveLength(0);
  });

  it("outsider sees only themselves; anon sees nothing", async () => {
    const { data } = await clientFor(w.outsider).from("profiles").select("id");
    expect(data!.map((r) => r.id)).toEqual([w.outsider.id]);

    const { data: anon } = await clientFor(w.anon)
      .from("profiles")
      .select("id");
    expect(anon ?? []).toHaveLength(0);
  });

  it("users update their own name and timezone", async () => {
    const { error } = await clientFor(w.memberA)
      .from("profiles")
      .update({ display_name: "Mem", timezone: "America/Chicago" })
      .eq("id", w.memberA.id);
    expect(error).toBeNull();
    expect(await profile(w.memberA.id)).toMatchObject({
      display_name: "Mem",
      timezone: "America/Chicago",
    });
  });

  it("users cannot update anyone else's profile, even an admin", async () => {
    await clientFor(w.ownerA)
      .from("profiles")
      .update({ display_name: "Renamed" })
      .eq("id", w.memberA.id);
    expect((await profile(w.memberA.id)).display_name).not.toBe("Renamed");
  });

  it("users cannot insert or delete profiles, or set avatar paths directly", async () => {
    const { error: insertError } = await clientFor(w.outsider)
      .from("profiles")
      .insert({ id: w.outsider.id });
    expect(insertError).not.toBeNull();

    await clientFor(w.outsider)
      .from("profiles")
      .delete()
      .eq("id", w.outsider.id);
    expect(await profile(w.outsider.id)).toBeTruthy();

    const { error: avatarError } = await clientFor(w.outsider)
      .from("profiles")
      .update({ avatar_path: `${w.groupA}/x/y.jpg` })
      .eq("id", w.outsider.id);
    expect(avatarError).not.toBeNull();
  });

  it("removed members stop seeing the group's people", async () => {
    await removeMember(w.groupA, w.formerA.id);
    const { data } = await clientFor(w.formerA).from("profiles").select("id");
    expect(data!.map((r) => r.id)).toEqual([w.formerA.id]);
  });
});
