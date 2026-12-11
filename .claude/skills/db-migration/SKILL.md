---
name: db-migration
description: Use for any Supabase schema change in familysocial (new table, column, function, trigger, index or RLS policy). Enforces group_id on content rows, RLS on every table, and matching isolation tests.
---

# Supabase migration (familysocial)

## Steps

1. Read `docs/tech-spec.md` sections 4 (data model) and 5 (access control) for the table you are touching.
2. Create the file: `supabase migration new <verb_noun>` (e.g. `create_discussions`). Never edit a migration that is already merged; add a new one.
3. Write the SQL using the template below.
4. Apply locally: `supabase db reset` (re-runs everything + seed). Fix errors until clean.
5. Regenerate types: `pnpm db:types`.
6. Add or extend isolation tests with the `rls-tests` skill. A migration without tests is not done.
7. Ask the `access-control-reviewer` agent to review the migration.

## Checklist for every content table

- [ ] `group_id uuid not null references public.groups(id) on delete cascade`
- [ ] Author column (`author_id` / `uploader_id` / `user_id`) `references public.profiles(id)`
- [ ] `alter table ... enable row level security;`
- [ ] Policies for select, insert, update, delete (pattern below); no `using (true)`
- [ ] Trigger `enforce_same_group` if the row points at a parent (post, event, discussion, album, media, comment) so the child's `group_id` equals the parent's
- [ ] Trigger `prevent_group_change` so `group_id` is immutable on update
- [ ] Index `(group_id, created_at desc)`; indexes on every FK used in joins
- [ ] `updated_at` trigger if rows are editable
- [ ] Generated `search tsvector` + GIN index if the table is searchable
- [ ] Check constraints for enums and "exactly one subject" columns

## Template

```sql
create table public.discussions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  title text not null check (char_length(title) between 1 and 200),
  body text,
  event_id uuid references public.events(id) on delete set null,
  pinned boolean not null default false,
  resolved_at timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(body, ''))
  ) stored
);

create index discussions_group_activity_idx on public.discussions (group_id, pinned desc, last_activity_at desc);
create index discussions_search_idx on public.discussions using gin (search);

alter table public.discussions enable row level security;

create policy "members read" on public.discussions
  for select to authenticated using (public.is_group_member(group_id));

create policy "members create own" on public.discussions
  for insert to authenticated
  with check (public.is_group_member(group_id) and created_by = auth.uid());

create policy "author or admin update" on public.discussions
  for update to authenticated
  using (public.is_group_member(group_id) and (created_by = auth.uid() or public.is_group_admin(group_id)))
  with check (public.is_group_member(group_id));

create policy "author or admin delete" on public.discussions
  for delete to authenticated
  using (created_by = auth.uid() or public.is_group_admin(group_id));

create trigger discussions_same_group before insert or update on public.discussions
  for each row execute function public.enforce_same_group('events', 'event_id');
create trigger discussions_group_immutable before update on public.discussions
  for each row execute function public.prevent_group_change();
create trigger discussions_updated_at before update on public.discussions
  for each row execute function public.set_updated_at();
```

## Helper functions

The first migration defines these; reuse them, don't redefine:

- `is_group_member(gid)`, `is_group_admin(gid)`, `group_role(gid)`, `shares_group_with(uid)`: `security definer`, `stable`, `set search_path = ''`, fully qualified names inside.
- `enforce_same_group(parent_table, fk_column)`: raises if the parent row's `group_id` differs (skips when the FK is null).
- `prevent_group_change()`, `set_updated_at()`.

## Pitfalls

- A `security definer` function without `set search_path = ''` is a vulnerability.
- Policies that join through parent tables are slow and easy to get wrong; that's why `group_id` is denormalized.
- `for update` needs both `using` (which rows) and `with check` (what they may become).
- Views bypass RLS unless created `with (security_invoker = true)`.
- RPCs that return content must be `security invoker` unless they only do a narrow privileged action (like `accept_invite`) and check `auth.uid()` themselves.
