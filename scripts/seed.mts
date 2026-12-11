// Local seed world (see .claude/skills/seed-data). Fictional people only.
// Run: supabase db reset && pnpm db:seed
// Re-running is safe: existing users, groups and memberships are kept.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.SEED_PASSWORD;
if (!url || !serviceKey || !password) {
  throw new Error(
    "Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SEED_PASSWORD in .env.local",
  );
}
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  throw new Error(`Refusing to seed a non-local database: ${url}`);
}

const db = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

type Person = { first: string; name: string; tz?: string };

const parkers: Person[] = [
  { first: "dan", name: "Dan Parker" },
  { first: "jen", name: "Jen Parker" },
  { first: "ava", name: "Ava Parker" },
  { first: "owen", name: "Owen Parker" },
  { first: "ruby", name: "Ruby Parker" },
];
const extended: Person[] = [
  { first: "walt", name: "Grandpa Walt", tz: "America/Phoenix" },
  { first: "june", name: "Grandma June", tz: "America/Phoenix" },
  { first: "mike", name: "Mike Parker", tz: "America/Denver" },
  { first: "sara", name: "Sara Parker", tz: "America/Denver" },
  { first: "leo", name: "Leo Parker", tz: "America/Denver" },
  { first: "mia", name: "Mia Parker", tz: "America/Denver" },
  { first: "noah", name: "Noah Parker", tz: "America/Denver" },
  { first: "tom", name: "Tom Alvarez" },
  { first: "kim", name: "Kim Alvarez" },
  { first: "sam", name: "Sam Alvarez" },
  { first: "zoe", name: "Zoe Alvarez" },
  { first: "eli", name: "Eli Alvarez" },
];
const graceLife: Person[] = [
  { first: "marcus", name: "Marcus Bell" },
  { first: "tasha", name: "Tasha Bell" },
  { first: "hank", name: "Hank Ortiz" },
  { first: "rosa", name: "Rosa Ortiz" },
  { first: "priya", name: "Priya Shah" },
  { first: "neil", name: "Neil Shah" },
  { first: "beth", name: "Beth Hollis" },
  { first: "carl", name: "Carl Hollis" },
];
const rookies: Person[] = [
  { first: "lisa", name: "Coach Lisa" },
  { first: "gabe", name: "Gabe Moreno" },
  { first: "ivy", name: "Ivy Chen" },
  { first: "jack", name: "Jack Doyle" },
  { first: "kara", name: "Kara Doyle" },
  { first: "luis", name: "Luis Romero" },
  { first: "maya", name: "Maya Romero" },
  { first: "nate", name: "Nate Fisher" },
  { first: "omar", name: "Omar Haddad" },
  { first: "pia", name: "Pia Lund" },
  { first: "quinn", name: "Quinn Avery" },
];
const outsider: Person = { first: "olive", name: "Olive Outsider" };

const everyone = [...parkers, ...extended, ...graceLife, ...rookies, outsider];

// Fixed ids so docs and tests can point at them.
const GROUPS = {
  parkerFamily: "10000000-0000-4000-8000-000000000001",
  parkerExtended: "10000000-0000-4000-8000-000000000002",
  graceLife: "10000000-0000-4000-8000-000000000003",
  rookies: "10000000-0000-4000-8000-000000000004",
} as const;

async function ensureUsers() {
  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const byEmail = new Map(data.users.map((u) => [u.email, u.id]));
  const ids: Record<string, string> = {};

  for (const p of everyone) {
    const email = `${p.first}@example.test`;
    let id = byEmail.get(email);
    if (!id) {
      const { data: created, error: createError } =
        await db.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { display_name: p.name },
        });
      if (createError || !created.user) throw createError;
      id = created.user.id;
    }
    ids[p.first] = id;
    const { error: profileError } = await db
      .from("profiles")
      .update({ display_name: p.name, timezone: p.tz ?? "America/Chicago" })
      .eq("id", id);
    if (profileError) throw profileError;
  }
  return ids;
}

async function ensureGroup(
  id: string,
  name: string,
  type: "family" | "general",
  ownerId: string,
) {
  const { data } = await db
    .from("groups")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (data) return;
  // The insert trigger adds the owner's membership row.
  const { error } = await db
    .from("groups")
    .insert({ id, name, type, owner_id: ownerId });
  if (error) throw error;
}

async function addMembers(
  groupId: string,
  members: { id: string; role?: "admin" | "member" }[],
) {
  const { error } = await db.from("group_members").upsert(
    members.map((m) => ({
      group_id: groupId,
      user_id: m.id,
      role: m.role ?? "member",
    })),
    { onConflict: "group_id,user_id", ignoreDuplicates: true },
  );
  if (error) throw error;
}

const ids = await ensureUsers();
const id = (first: string) => ids[first];

await ensureGroup(GROUPS.parkerFamily, "Parker Family", "family", id("dan"));
await addMembers(GROUPS.parkerFamily, [
  { id: id("jen"), role: "admin" },
  ...["ava", "owen", "ruby"].map((f) => ({ id: id(f) })),
]);

await ensureGroup(
  GROUPS.parkerExtended,
  "Parker Extended",
  "family",
  id("jen"),
);
await addMembers(GROUPS.parkerExtended, [
  { id: id("dan"), role: "admin" },
  { id: id("june"), role: "admin" },
  ...["ava", "owen", "ruby", ...extended.map((p) => p.first)]
    .filter((f) => f !== "june")
    .map((f) => ({ id: id(f) })),
]);

await ensureGroup(
  GROUPS.graceLife,
  "Grace Life Group",
  "general",
  id("marcus"),
);
await addMembers(GROUPS.graceLife, [
  { id: id("tasha"), role: "admin" },
  { id: id("dan") },
  { id: id("jen") },
  ...graceLife.slice(2).map((p) => ({ id: id(p.first) })),
]);

await ensureGroup(GROUPS.rookies, "Rookies Softball", "general", id("lisa"));
await addMembers(GROUPS.rookies, [
  { id: id("dan") },
  ...rookies.slice(1).map((p) => ({ id: id(p.first) })),
]);

const { data: counts } = await db
  .from("groups")
  .select("name, group_members(count)")
  .in("id", Object.values(GROUPS));
for (const g of counts ?? []) {
  console.log(
    `${g.name}: ${(g.group_members as { count: number }[])[0]?.count} members`,
  );
}
console.log(
  `Seeded ${everyone.length} people. Sign in as dan@example.test (codes arrive in Mailpit at http://127.0.0.1:56324).`,
);
