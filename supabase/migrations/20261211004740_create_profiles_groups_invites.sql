-- M1: profiles, groups, memberships, invites.
-- Access model: docs/tech-spec.md section 5. Every table has RLS, explicit
-- column grants (so clients can't set owner/plan/role columns), and tests in
-- tests/rls/.

-- ---------------------------------------------------------------------------
-- Generic trigger helpers (reused by every later content table)
-- ---------------------------------------------------------------------------

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- group_id is immutable once a row exists.
create function public.prevent_group_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.group_id is distinct from old.group_id then
    raise exception 'group_id cannot change' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Usage: execute function public.enforce_same_group('<parent_table>', '<fk_column>')
-- Raises unless the parent row (public.<parent_table>) has the same group_id.
-- Skips when the FK column is null. Security definer so the check sees the
-- parent even when the caller can't, and fails closed either way.
create function public.enforce_same_group()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent_table text := tg_argv[0];
  v_fk_column text := tg_argv[1];
  v_parent_id uuid;
  v_parent_group uuid;
begin
  execute format('select ($1).%I', v_fk_column) using new into v_parent_id;
  if v_parent_id is null then
    return new;
  end if;
  execute format('select group_id from public.%I where id = $1', v_parent_table)
    using v_parent_id into v_parent_group;
  if v_parent_group is distinct from new.group_id then
    raise exception '% must belong to the same group', v_parent_table using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 60),
  avatar_path text,
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  type text not null default 'family' check (type in ('family', 'general')),
  cover_path text,
  owner_id uuid not null default auth.uid() references public.profiles (id),
  -- Plan columns are written only by the billing webhook (service role). Values mirror src/lib/plans.ts.
  plan text not null default 'free' check (plan in ('free', 'paid')),
  storage_limit_bytes bigint not null default 5368709120 check (storage_limit_bytes >= 0),
  member_limit integer check (member_limit is null or member_limit > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index groups_owner_idx on public.groups (owner_id);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  notify_level text not null default 'all' check (notify_level in ('all', 'highlights', 'off')),
  digest boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create index group_members_user_idx on public.group_members (user_id);
-- Exactly one owner per group (the creation trigger guarantees at least one).
create unique index group_members_one_owner_idx on public.group_members (group_id) where role = 'owner';

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  -- SHA-256 (hex) of the raw token. The raw token only ever appears in the link.
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid not null default auth.uid() references public.profiles (id),
  role text not null default 'member' check (role in ('admin', 'member')),
  expires_at timestamptz not null default now() + interval '30 days',
  max_uses integer check (max_uses is null or max_uses > 0),
  use_count integer not null default 0 check (use_count >= 0),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  -- Links can't be made to live forever, even through the API directly.
  constraint group_invites_max_lifetime check (expires_at <= created_at + interval '90 days')
);

create index group_invites_group_idx on public.group_invites (group_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Access helpers (security definer so policies can call them without recursion)
-- ---------------------------------------------------------------------------

create function public.is_group_member(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = gid and m.user_id = (select auth.uid())
  );
$$;

create function public.group_role(gid uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.group_members m
  where m.group_id = gid and m.user_id = (select auth.uid());
$$;

create function public.is_group_admin(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = gid and m.user_id = (select auth.uid()) and m.role in ('owner', 'admin')
  );
$$;

create function public.shares_group_with(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = uid
  );
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Every auth user gets a profile.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 60), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- The creator of a group becomes its owner member.
create function public.handle_new_group()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.group_members (group_id, user_id, role)
  values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;

create trigger groups_add_owner
  after insert on public.groups
  for each row execute function public.handle_new_group();

-- Membership rows: group/user never change; only admins change roles, never
-- to or from owner; members change only their own notification settings.
-- Requests without a user (service role, migrations) are not restricted.
create function public.guard_member_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.group_id is distinct from old.group_id or new.user_id is distinct from old.user_id then
    raise exception 'membership group and user cannot change' using errcode = '42501';
  end if;
  -- Only trusted backends (service role, or a direct database session with no
  -- API role, e.g. migrations) skip the checks below. Everyone else fails closed.
  if auth.role() = 'service_role' or (auth.role() is null and auth.uid() is null) then
    return new;
  end if;
  if new.role is distinct from old.role then
    if not public.is_group_admin(old.group_id) then
      raise exception 'only admins can change roles' using errcode = '42501';
    end if;
    if old.role = 'owner' or new.role = 'owner' then
      raise exception 'ownership cannot be changed here' using errcode = '42501';
    end if;
  end if;
  if (new.notify_level, new.digest) is distinct from (old.notify_level, old.digest)
     and new.user_id <> auth.uid() then
    raise exception 'members change only their own notification settings' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- A turned-off invite link stays off.
create function public.guard_invite_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'a revoked invite cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger group_invites_guard before update on public.group_invites
  for each row execute function public.guard_invite_update();
create trigger group_members_guard before update on public.group_members
  for each row execute function public.guard_member_update();
create trigger group_invites_group_immutable before update on public.group_invites
  for each row execute function public.prevent_group_change();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger groups_updated_at before update on public.groups
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Privileges: start from nothing, then grant only what clients need.
-- Anon gets no table access at all.
-- ---------------------------------------------------------------------------

revoke all on public.profiles, public.groups, public.group_members, public.group_invites from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, timezone) on public.profiles to authenticated;

grant select, delete on public.groups to authenticated;
grant insert (name, type) on public.groups to authenticated;
grant update (name, type) on public.groups to authenticated;

grant select, delete on public.group_members to authenticated;
grant update (role, notify_level, digest) on public.group_members to authenticated;

grant select, delete on public.group_invites to authenticated;
grant insert (group_id, token_hash, role, expires_at, max_uses) on public.group_invites to authenticated;
grant update (revoked_at) on public.group_invites to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_invites enable row level security;

-- profiles
create policy "read own or shared-group profiles" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_group_with(id));

create policy "update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- groups
-- owner_id is included so INSERT ... RETURNING works before the owner
-- membership row (added by an AFTER trigger) is visible.
create policy "members read" on public.groups
  for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_group_member(id));

create policy "signed-in users create, as owner" on public.groups
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "admins update" on public.groups
  for update to authenticated
  using (public.is_group_admin(id))
  with check (public.is_group_admin(id));

create policy "owner deletes" on public.groups
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- group_members (no insert policy: joining is only through accept_invite)
create policy "members read roster" on public.group_members
  for select to authenticated
  using (public.is_group_member(group_id));

create policy "self or admin update" on public.group_members
  for update to authenticated
  using (user_id = (select auth.uid()) or public.is_group_admin(group_id))
  with check (user_id = (select auth.uid()) or public.is_group_admin(group_id));

create policy "leave, or admin removes; never the owner" on public.group_members
  for delete to authenticated
  using (role <> 'owner' and (user_id = (select auth.uid()) or public.is_group_admin(group_id)));

-- group_invites: admins only
create policy "admins read" on public.group_invites
  for select to authenticated
  using (public.is_group_admin(group_id));

create policy "admins create" on public.group_invites
  for insert to authenticated
  with check (public.is_group_admin(group_id) and created_by = (select auth.uid()));

create policy "admins revoke" on public.group_invites
  for update to authenticated
  using (public.is_group_admin(group_id))
  with check (public.is_group_admin(group_id));

create policy "admins delete" on public.group_invites
  for delete to authenticated
  using (public.is_group_admin(group_id));

-- ---------------------------------------------------------------------------
-- Invite RPCs (narrow privileged actions; both check the token themselves)
-- ---------------------------------------------------------------------------

-- What the /join page shows. Reveals the group's name only for a valid token.
create function public.invite_preview(p_token text)
returns table (
  status text,
  group_id uuid,
  group_name text,
  group_type text,
  inviter_name text,
  member_count integer,
  already_member boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inv public.group_invites%rowtype;
begin
  select * into v_inv from public.group_invites i
  where i.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');

  if not found then
    return query select 'not_found'::text, null::uuid, null::text, null::text, null::text, null::integer, false;
    return;
  end if;
  if v_inv.revoked_at is not null then
    return query select 'revoked'::text, null::uuid, null::text, null::text, null::text, null::integer, false;
    return;
  end if;
  if v_inv.expires_at <= now() then
    return query select 'expired'::text, null::uuid, null::text, null::text, null::text, null::integer, false;
    return;
  end if;
  if v_inv.max_uses is not null and v_inv.use_count >= v_inv.max_uses then
    return query select 'used_up'::text, null::uuid, null::text, null::text, null::text, null::integer, false;
    return;
  end if;

  return query
  select
    'ok'::text,
    g.id,
    g.name,
    g.type,
    p.display_name,
    (select count(*)::integer from public.group_members m where m.group_id = g.id),
    exists (
      select 1 from public.group_members m
      where m.group_id = g.id and m.user_id = (select auth.uid())
    )
  from public.groups g
  left join public.profiles p on p.id = v_inv.created_by
  where g.id = v_inv.group_id;
end;
$$;

-- Join a group with an invite token. Returns the group id.
-- Errors (message is a stable code the app maps to friendly text):
--   not_signed_in, invite_invalid, group_full
create function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.group_invites%rowtype;
  v_limit integer;
begin
  if v_uid is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;

  select * into v_inv from public.group_invites i
  where i.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  for update;

  if not found
     or v_inv.revoked_at is not null
     or v_inv.expires_at <= now()
     or (v_inv.max_uses is not null and v_inv.use_count >= v_inv.max_uses) then
    raise exception 'invite_invalid' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.group_members m where m.group_id = v_inv.group_id and m.user_id = v_uid) then
    return v_inv.group_id;
  end if;

  -- Lock the group row so concurrent joins can't overshoot the member limit.
  select g.member_limit into v_limit from public.groups g where g.id = v_inv.group_id for update;
  if v_limit is not null
     and (select count(*) from public.group_members m where m.group_id = v_inv.group_id) >= v_limit then
    raise exception 'group_full' using errcode = 'P0001';
  end if;

  insert into public.group_members (group_id, user_id, role)
  values (v_inv.group_id, v_uid, v_inv.role);

  update public.group_invites set use_count = use_count + 1 where id = v_inv.id;

  return v_inv.group_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges. Supabase grants EXECUTE to anon by default; narrow it.
-- ---------------------------------------------------------------------------

revoke execute on function
  public.is_group_member(uuid),
  public.group_role(uuid),
  public.is_group_admin(uuid),
  public.shares_group_with(uuid),
  public.accept_invite(text),
  public.handle_new_user(),
  public.handle_new_group(),
  public.enforce_same_group(),
  public.guard_member_update(),
  public.guard_invite_update(),
  public.prevent_group_change(),
  public.set_updated_at()
from public, anon, authenticated;

grant execute on function
  public.is_group_member(uuid),
  public.group_role(uuid),
  public.is_group_admin(uuid),
  public.shares_group_with(uuid),
  public.accept_invite(text)
to authenticated;

revoke execute on function public.invite_preview(text) from public;
grant execute on function public.invite_preview(text) to anon, authenticated;

-- Future functions in public: no EXECUTE for anon/public unless granted on purpose.
alter default privileges in schema public revoke execute on functions from public, anon;
