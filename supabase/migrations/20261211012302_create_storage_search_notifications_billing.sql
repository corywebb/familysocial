-- Schema for M3 (media storage), M6 (search), M7 (notifications, push) and
-- M8 (billing). Tests: tests/rls/platform.test.ts.

-- ---------------------------------------------------------------------------
-- M3: private media bucket. Object path: {group_id}/{media_id}/{filename}.
-- ---------------------------------------------------------------------------

-- The group a storage path belongs to, or null if the path isn't group-shaped.
create function public.path_group_id(object_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(object_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(object_name, '/', 1)::uuid
  end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 209715200, array['image/*', 'video/*'])
on conflict (id) do nothing;

create policy "media: members read their group's files" on storage.objects
  for select to authenticated
  using (bucket_id = 'media' and public.is_group_member(public.path_group_id(name)));

create policy "media: members upload into their group's folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and public.is_group_member(public.path_group_id(name))
    and owner_id = (select auth.uid())::text
  );

create policy "media: uploader or admin deletes" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'media'
    and public.is_group_member(public.path_group_id(name))
    and (owner_id = (select auth.uid())::text or public.is_group_admin(public.path_group_id(name)))
  );

-- Bytes used per group (RLS on media applies, so members see only their groups).
create view public.group_storage_usage
with (security_invoker = true) as
  select group_id, coalesce(sum(bytes), 0)::bigint as bytes_used
  from public.media
  group by group_id;

grant select on public.group_storage_usage to authenticated;

-- ---------------------------------------------------------------------------
-- M6: search. Security invoker, so RLS filters every branch.
-- ---------------------------------------------------------------------------

create function public.search_content(
  p_group_ids uuid[],
  p_query text,
  p_types text[] default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_person uuid default null
)
returns table (
  kind text,
  id uuid,
  group_id uuid,
  parent_id uuid,
  title text,
  snippet text,
  author_id uuid,
  created_at timestamptz,
  rank real
)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (select websearch_to_tsquery('english', coalesce(p_query, '')) as tsq)
  select * from (
    select 'post'::text, p.id, p.group_id, null::uuid, null::text,
      ts_headline('english', coalesce(p.body, ''), q.tsq, 'MaxFragments=1,MaxWords=25,MinWords=8'),
      p.author_id, p.created_at, ts_rank(p.search, q.tsq)
    from public.posts p, q
    where p.search @@ q.tsq
      and (p_types is null or 'post' = any (p_types))
      and (p_person is null or p.author_id = p_person)
      and p.group_id = any (p_group_ids)
      and (p_from is null or p.created_at >= p_from) and (p_to is null or p.created_at < p_to)
    union all
    select 'comment', c.id, c.group_id,
      coalesce(c.post_id, c.event_id, c.media_id, c.discussion_id), null,
      ts_headline('english', c.body, q.tsq, 'MaxFragments=1,MaxWords=25,MinWords=8'),
      c.author_id, c.created_at, ts_rank(c.search, q.tsq)
    from public.comments c, q
    where c.search @@ q.tsq and c.deleted_at is null
      and (p_types is null or 'comment' = any (p_types))
      and (p_person is null or c.author_id = p_person)
      and c.group_id = any (p_group_ids)
      and (p_from is null or c.created_at >= p_from) and (p_to is null or c.created_at < p_to)
    union all
    select 'discussion', d.id, d.group_id, null, d.title,
      ts_headline('english', coalesce(d.title, '') || ' ' || coalesce(d.body, ''), q.tsq, 'MaxFragments=1,MaxWords=25,MinWords=8'),
      d.created_by, d.created_at, ts_rank(d.search, q.tsq)
    from public.discussions d, q
    where d.search @@ q.tsq
      and (p_types is null or 'discussion' = any (p_types))
      and (p_person is null or d.created_by = p_person)
      and d.group_id = any (p_group_ids)
      and (p_from is null or d.created_at >= p_from) and (p_to is null or d.created_at < p_to)
    union all
    select 'event', e.id, e.group_id, null, e.title,
      ts_headline('english', coalesce(e.title, '') || ' ' || coalesce(e.description, ''), q.tsq, 'MaxFragments=1,MaxWords=25,MinWords=8'),
      e.created_by, e.starts_at, ts_rank(e.search, q.tsq)
    from public.events e, q
    where e.search @@ q.tsq
      and (p_types is null or 'event' = any (p_types))
      and (p_person is null or e.created_by = p_person)
      and e.group_id = any (p_group_ids)
      and (p_from is null or e.starts_at >= p_from) and (p_to is null or e.starts_at < p_to)
    union all
    select 'album', a.id, a.group_id, null, a.title, a.title,
      a.created_by, a.created_at, ts_rank(a.search, q.tsq)
    from public.albums a, q
    where a.search @@ q.tsq
      and (p_types is null or 'album' = any (p_types))
      and (p_person is null or a.created_by = p_person)
      and a.group_id = any (p_group_ids)
      and (p_from is null or a.created_at >= p_from) and (p_to is null or a.created_at < p_to)
  ) results (kind, id, group_id, parent_id, title, snippet, author_id, created_at, rank)
  order by rank desc, created_at desc
  limit 50;
$$;

-- ---------------------------------------------------------------------------
-- M7: notifications and push subscriptions
-- ---------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  type text not null check (type in (
    'new_post', 'mention', 'tag', 'comment', 'reply', 'discussion_reply',
    'event_reminder', 'photo_prompt', 'new_event', 'new_member'
  )),
  actor_id uuid default auth.uid() references public.profiles (id) on delete set null,
  -- Ids only (e.g. {"post_id": "..."}); the app loads content through RLS when shown.
  subject jsonb not null default '{}'::jsonb check (jsonb_typeof(subject) = 'object' and pg_column_size(subject) < 2048),
  read_at timestamptz,
  push_sent_at timestamptz, -- set by the server-side push sender (service role)
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_push_queue_idx on public.notifications (created_at) where push_sent_at is null;
create index notifications_group_idx on public.notifications (group_id);

create trigger notifications_group_immutable before update on public.notifications
  for each row execute function public.prevent_group_change();

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 2048),
  p256dh text not null check (char_length(p256dh) <= 256),
  auth text not null check (char_length(auth) <= 256),
  user_agent text check (char_length(user_agent) <= 512),
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------------
-- M8: billing (written only by the Stripe webhook with the service role)
-- ---------------------------------------------------------------------------

create table public.group_subscriptions (
  group_id uuid primary key references public.groups (id) on delete cascade,
  stripe_customer_id text,
  stripe_subscription_id text unique,
  price_id text,
  status text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger group_subscriptions_updated_at before update on public.group_subscriptions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Privileges and RLS
-- ---------------------------------------------------------------------------

revoke all on public.notifications, public.push_subscriptions, public.group_subscriptions from anon, authenticated;

grant select, delete on public.notifications to authenticated;
grant insert (user_id, group_id, type, subject) on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

grant select, delete on public.push_subscriptions to authenticated;
grant insert (endpoint, p256dh, auth, user_agent) on public.push_subscriptions to authenticated;

grant select on public.group_subscriptions to authenticated;

alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.group_subscriptions enable row level security;

-- Users see only their own notifications, and only while still in the group.
create policy "own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and public.is_group_member(group_id));
create policy "mark own read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "delete own" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
-- Fan-out from a member's own action: the actor is the caller, and both the
-- caller and the recipient are in the group.
create policy "members notify fellow members" on public.notifications for insert to authenticated
  with check (
    actor_id = (select auth.uid())
    and user_id <> (select auth.uid())
    and public.is_group_member(group_id)
    and exists (select 1 from public.group_members m where m.group_id = notifications.group_id and m.user_id = notifications.user_id)
  );

create policy "own push subscriptions" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "add own push subscription" on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "remove own push subscription" on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

-- Members never see billing; only the group's owner does.
create policy "owner reads billing" on public.group_subscriptions for select to authenticated
  using (exists (select 1 from public.groups g where g.id = group_id and g.owner_id = (select auth.uid())));

revoke execute on function public.search_content(uuid[], text, text[], timestamptz, timestamptz, uuid) from public, anon;
grant execute on function public.search_content(uuid[], text, text[], timestamptz, timestamptz, uuid) to authenticated;
revoke execute on function public.path_group_id(text) from public, anon;
grant execute on function public.path_group_id(text) to authenticated;

-- No public like counts (CLAUDE.md rule 6), enforced in the database: each
-- person reads only their own reactions.
drop policy "members read" on public.reactions;
create policy "own reactions read" on public.reactions for select to authenticated
  using (user_id = (select auth.uid()) and public.is_group_member(group_id));
