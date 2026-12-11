import { createHash, randomBytes, randomUUID } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

// Fixture world for cross-group isolation suites (see the rls-tests skill).
// The admin client only builds fixtures and double-checks rows; every
// assertion about access runs through a signed-in user's client.

type Client = SupabaseClient<Database>;
type Tables = Database["public"]["Tables"];

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const noSession = { auth: { autoRefreshToken: false, persistSession: false } };

let adminClient: Client | undefined;
export function admin(): Client {
  adminClient ??= createClient<Database>(
    url(),
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    noSession,
  );
  return adminClient;
}

export type Actor = { id: string; email: string; client: Client };

export type World = {
  groupA: string;
  groupB: string;
  ownerA: Actor;
  adminA: Actor;
  memberA: Actor;
  ownerB: Actor;
  both: Actor;
  outsider: Actor;
  formerA: Actor;
  anon: Actor;
};

const PASSWORD = "rls-test-password-1";

/** Creates a confirmed auth user (profile via trigger) and signs them in. */
export async function createActor(label: string): Promise<Actor> {
  const email = `${label}-${randomUUID().slice(0, 8)}@rls.test`;
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: label },
  });
  if (error || !data.user) throw error ?? new Error("createUser failed");

  const client = createClient<Database>(url(), anonKey(), noSession);
  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password: PASSWORD,
  });
  if (signInError) throw signInError;
  return { id: data.user.id, email, client };
}

function anonActor(): Actor {
  return {
    id: "00000000-0000-0000-0000-000000000000",
    email: "",
    client: createClient<Database>(url(), anonKey(), noSession),
  };
}

export function clientFor(actor: Actor): Client {
  return actor.client;
}

/** Admin insert that returns the row. Use for fixtures only. */
export async function seedRow<T extends keyof Tables>(
  table: T,
  values: Tables[T]["Insert"],
): Promise<Tables[T]["Row"]> {
  const { data, error } = await admin()
    .from(table)
    // The generic table name defeats supabase-js's overloads; values are typed above.
    .insert(values as never)
    .select()
    .single();
  if (error) throw error;
  return data as unknown as Tables[T]["Row"];
}

export async function addMember(
  groupId: string,
  userId: string,
  role: "admin" | "member" = "member",
) {
  await seedRow("group_members", {
    group_id: groupId,
    user_id: userId,
    role,
  });
}

export async function removeMember(groupId: string, userId: string) {
  const { error } = await admin()
    .from("group_members")
    .delete()
    .eq("group_id", groupId)
    .eq("user_id", userId);
  if (error) throw error;
}

/** Group created by the admin client on behalf of `owner` (owner row via trigger). */
export async function createGroup(owner: Actor, name: string) {
  const row = await seedRow("groups", { name, owner_id: owner.id });
  return row.id;
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Inserts an invite with the admin client and returns the raw token. */
export async function seedInvite(
  groupId: string,
  createdBy: string,
  values: Partial<Tables["group_invites"]["Insert"]> = {},
) {
  const token = randomBytes(32).toString("base64url");
  const row = await seedRow("group_invites", {
    group_id: groupId,
    created_by: createdBy,
    token_hash: hashToken(token),
    ...values,
  });
  return { token, id: row.id };
}

export async function createWorld(): Promise<World> {
  const [ownerA, adminA, memberA, ownerB, both, outsider, formerA] =
    await Promise.all([
      createActor("ownerA"),
      createActor("adminA"),
      createActor("memberA"),
      createActor("ownerB"),
      createActor("both"),
      createActor("outsider"),
      createActor("formerA"),
    ]);

  const groupA = await createGroup(ownerA, "Group A");
  const groupB = await createGroup(ownerB, "Group B");
  await addMember(groupA, adminA.id, "admin");
  await addMember(groupA, memberA.id);
  await addMember(groupA, both.id);
  await addMember(groupB, both.id);
  await addMember(groupA, formerA.id);

  return {
    groupA,
    groupB,
    ownerA,
    adminA,
    memberA,
    ownerB,
    both,
    outsider,
    formerA,
    anon: anonActor(),
  };
}
