import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";

// Guards that hold for every table, so a new table can't ship without RLS
// (CLAUDE.md rule 3). Per-table isolation suites live next to this file.
const sql = postgres(
  process.env.SUPABASE_DB_URL ??
    "postgresql://postgres:postgres@127.0.0.1:56322/postgres",
  { max: 1, onnotice: () => {} },
);

afterAll(async () => {
  await sql.end();
});

describe("schema guards", () => {
  it("every table in public has row level security enabled", async () => {
    const rows = await sql<{ table_name: string }[]>`
      select c.relname as table_name
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
    `;
    expect(rows.map((r) => r.table_name)).toEqual([]);
  });

  it("every security definer function in public pins search_path", async () => {
    const rows = await sql<{ fn: string }[]>`
      select p.proname as fn
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef
        and not exists (
          select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%'
        )
    `;
    expect(rows.map((r) => r.fn)).toEqual([]);
  });

  it("views in public use security_invoker so RLS applies", async () => {
    const rows = await sql<{ view_name: string }[]>`
      select c.relname as view_name
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'v'
        and not coalesce('security_invoker=true' = any(c.reloptions), false)
        and not coalesce('security_invoker=on' = any(c.reloptions), false)
    `;
    expect(rows.map((r) => r.view_name)).toEqual([]);
  });
});
