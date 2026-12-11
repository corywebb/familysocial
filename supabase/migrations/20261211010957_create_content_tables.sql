-- Shared content schema (tech spec section 4 "Content"): the tables M2 (feed),
-- M3 (media), M4 (events) and M5 (discussions) build on. Every row carries
-- group_id; children are checked against their parent's group; group_id is
-- immutable; clients write only granted columns. Tests: tests/rls/content.test.ts.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles (id),
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 10000),
  location text check (char_length(location) <= 500),
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  photo_prompt_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(location, ''))
  ) stored,
  check (ends_at is null or ends_at >= starts_at)
);

create table public.albums (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles (id),
  title text not null check (char_length(title) between 1 and 200),
  event_id uuid unique references public.events (id) on delete set null,
  cover_media_id uuid, -- FK added after media exists
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (to_tsvector('english', coalesce(title, ''))) stored
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id),
  kind text not null default 'post' check (kind in ('post', 'status')),
  body text check (char_length(body) <= 10000),
  place text check (char_length(place) <= 200),
  link_url text check (char_length(link_url) <= 2048 and link_url ~ '^https?://'),
  link_preview jsonb, -- written by the server after an SSRF-guarded fetch
  event_id uuid references public.events (id) on delete set null,
  album_id uuid references public.albums (id) on delete set null,
  share_id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    to_tsvector('english', coalesce(body, '') || ' ' || coalesce(place, ''))
  ) stored
);

create table public.media (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  uploader_id uuid not null default auth.uid() references public.profiles (id),
  album_id uuid references public.albums (id) on delete set null,
  post_id uuid references public.posts (id) on delete set null,
  kind text not null check (kind in ('image', 'video')),
  storage_path text not null check (char_length(storage_path) <= 1024),
  mux_upload_id text,
  mux_asset_id text,
  mux_playback_id text,
  status text not null default 'uploading' check (status in ('uploading', 'processing', 'ready', 'failed')),
  width integer check (width > 0),
  height integer check (height > 0),
  duration_s numeric check (duration_s >= 0),
  bytes bigint not null default 0 check (bytes >= 0),
  taken_at timestamptz,
  created_at timestamptz not null default now(),
  -- The first path segment is the group (storage policies check it).
  check (split_part(storage_path, '/', 1) = group_id::text)
);

alter table public.albums
  add constraint albums_cover_media_fk foreign key (cover_media_id) references public.media (id) on delete set null;

create table public.post_tags (
  group_id uuid not null references public.groups (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.event_rsvps (
  group_id uuid not null references public.groups (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  status text not null check (status in ('going', 'maybe', 'no')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table public.discussions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles (id),
  title text not null check (char_length(title) between 1 and 200),
  body text check (char_length(body) <= 10000),
  event_id uuid references public.events (id) on delete set null,
  pinned boolean not null default false,
  resolved_at timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(body, ''))
  ) stored
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id),
  post_id uuid references public.posts (id) on delete cascade,
  event_id uuid references public.events (id) on delete cascade,
  media_id uuid references public.media (id) on delete cascade,
  discussion_id uuid references public.discussions (id) on delete cascade,
  parent_id uuid references public.comments (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 10000),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (to_tsvector('english', coalesce(body, ''))) stored,
  check (num_nonnulls(post_id, event_id, media_id, discussion_id) = 1)
);

create table public.reactions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  media_id uuid references public.media (id) on delete cascade,
  discussion_id uuid references public.discussions (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, comment_id, media_id, discussion_id) = 1),
  unique nulls not distinct (user_id, emoji, post_id, comment_id, media_id, discussion_id)
);

create table public.discussion_follows (
  group_id uuid not null references public.groups (id) on delete cascade,
  discussion_id uuid not null references public.discussions (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  muted boolean not null default false,
  last_read_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (discussion_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index posts_group_feed_idx on public.posts (group_id, created_at desc, id desc);
create index posts_share_idx on public.posts (share_id);
create index posts_event_idx on public.posts (event_id) where event_id is not null;
create index posts_album_idx on public.posts (album_id) where album_id is not null;
create index posts_search_idx on public.posts using gin (search);

create index post_tags_user_idx on public.post_tags (user_id);
create index post_tags_group_idx on public.post_tags (group_id);

create index events_group_start_idx on public.events (group_id, starts_at);
create index events_prompt_idx on public.events (ends_at) where photo_prompt_sent_at is null;
create index events_search_idx on public.events using gin (search);

create index event_rsvps_group_idx on public.event_rsvps (group_id);
create index event_rsvps_user_idx on public.event_rsvps (user_id);

create index albums_group_idx on public.albums (group_id, created_at desc);
create index albums_search_idx on public.albums using gin (search);

create index media_group_idx on public.media (group_id, created_at desc);
create index media_album_idx on public.media (album_id, taken_at desc nulls last) where album_id is not null;
create index media_post_idx on public.media (post_id) where post_id is not null;

create index discussions_group_activity_idx on public.discussions (group_id, pinned desc, last_activity_at desc);
create index discussions_search_idx on public.discussions using gin (search);

create index comments_post_idx on public.comments (post_id, created_at) where post_id is not null;
create index comments_event_idx on public.comments (event_id, created_at) where event_id is not null;
create index comments_media_idx on public.comments (media_id, created_at) where media_id is not null;
create index comments_discussion_idx on public.comments (discussion_id, created_at) where discussion_id is not null;
create index comments_parent_idx on public.comments (parent_id) where parent_id is not null;
create index comments_group_idx on public.comments (group_id, created_at desc);
create index comments_search_idx on public.comments using gin (search);

create index reactions_post_idx on public.reactions (post_id) where post_id is not null;
create index reactions_comment_idx on public.reactions (comment_id) where comment_id is not null;
create index reactions_media_idx on public.reactions (media_id) where media_id is not null;
create index reactions_discussion_idx on public.reactions (discussion_id) where discussion_id is not null;
create index reactions_group_idx on public.reactions (group_id);

create index discussion_follows_user_idx on public.discussion_follows (user_id);
create index discussion_follows_group_idx on public.discussion_follows (group_id);

-- ---------------------------------------------------------------------------
-- Integrity triggers
-- ---------------------------------------------------------------------------

-- Same-group checks for every parent reference.
create trigger posts_same_group_event before insert or update on public.posts
  for each row execute function public.enforce_same_group('events', 'event_id');
create trigger posts_same_group_album before insert or update on public.posts
  for each row execute function public.enforce_same_group('albums', 'album_id');
create trigger albums_same_group_event before insert or update on public.albums
  for each row execute function public.enforce_same_group('events', 'event_id');
create trigger albums_same_group_cover before insert or update on public.albums
  for each row execute function public.enforce_same_group('media', 'cover_media_id');
create trigger media_same_group_album before insert or update on public.media
  for each row execute function public.enforce_same_group('albums', 'album_id');
create trigger media_same_group_post before insert or update on public.media
  for each row execute function public.enforce_same_group('posts', 'post_id');
create trigger post_tags_same_group before insert or update on public.post_tags
  for each row execute function public.enforce_same_group('posts', 'post_id');
create trigger event_rsvps_same_group before insert or update on public.event_rsvps
  for each row execute function public.enforce_same_group('events', 'event_id');
create trigger discussions_same_group_event before insert or update on public.discussions
  for each row execute function public.enforce_same_group('events', 'event_id');
create trigger comments_same_group_post before insert or update on public.comments
  for each row execute function public.enforce_same_group('posts', 'post_id');
create trigger comments_same_group_event before insert or update on public.comments
  for each row execute function public.enforce_same_group('events', 'event_id');
create trigger comments_same_group_media before insert or update on public.comments
  for each row execute function public.enforce_same_group('media', 'media_id');
create trigger comments_same_group_discussion before insert or update on public.comments
  for each row execute function public.enforce_same_group('discussions', 'discussion_id');
create trigger comments_same_group_parent before insert or update on public.comments
  for each row execute function public.enforce_same_group('comments', 'parent_id');
create trigger reactions_same_group_post before insert on public.reactions
  for each row execute function public.enforce_same_group('posts', 'post_id');
create trigger reactions_same_group_comment before insert on public.reactions
  for each row execute function public.enforce_same_group('comments', 'comment_id');
create trigger reactions_same_group_media before insert on public.reactions
  for each row execute function public.enforce_same_group('media', 'media_id');
create trigger reactions_same_group_discussion before insert on public.reactions
  for each row execute function public.enforce_same_group('discussions', 'discussion_id');
create trigger discussion_follows_same_group before insert or update on public.discussion_follows
  for each row execute function public.enforce_same_group('discussions', 'discussion_id');

-- group_id never changes.
create trigger posts_group_immutable before update on public.posts
  for each row execute function public.prevent_group_change();
create trigger events_group_immutable before update on public.events
  for each row execute function public.prevent_group_change();
create trigger albums_group_immutable before update on public.albums
  for each row execute function public.prevent_group_change();
create trigger media_group_immutable before update on public.media
  for each row execute function public.prevent_group_change();
create trigger discussions_group_immutable before update on public.discussions
  for each row execute function public.prevent_group_change();
create trigger comments_group_immutable before update on public.comments
  for each row execute function public.prevent_group_change();
create trigger event_rsvps_group_immutable before update on public.event_rsvps
  for each row execute function public.prevent_group_change();
create trigger discussion_follows_group_immutable before update on public.discussion_follows
  for each row execute function public.prevent_group_change();

-- updated_at
create trigger posts_updated_at before update on public.posts
  for each row execute function public.set_updated_at();
create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();
create trigger albums_updated_at before update on public.albums
  for each row execute function public.set_updated_at();
create trigger discussions_updated_at before update on public.discussions
  for each row execute function public.set_updated_at();
create trigger comments_updated_at before update on public.comments
  for each row execute function public.set_updated_at();
create trigger event_rsvps_updated_at before update on public.event_rsvps
  for each row execute function public.set_updated_at();

-- A reply must be about the same thing as the comment it replies to.
create function public.enforce_comment_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.comments%rowtype;
begin
  if new.parent_id is null then
    return new;
  end if;
  select * into p from public.comments where id = new.parent_id;
  if p.post_id is distinct from new.post_id
     or p.event_id is distinct from new.event_id
     or p.media_id is distinct from new.media_id
     or p.discussion_id is distinct from new.discussion_id then
    raise exception 'a reply must be on the same subject as its parent' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger comments_parent_subject before insert or update on public.comments
  for each row execute function public.enforce_comment_parent();

-- Only people in the group can be tagged.
create function public.enforce_tag_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.group_members m where m.group_id = new.group_id and m.user_id = new.user_id
  ) then
    raise exception 'only group members can be tagged' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger post_tags_member before insert on public.post_tags
  for each row execute function public.enforce_tag_member();

-- Only admins pin topics. (Resolving is covered by the update policy: creator or admin.)
create function public.guard_discussion_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.role() = 'service_role' or (auth.role() is null and auth.uid() is null) then
    return new;
  end if;
  if new.pinned is distinct from old.pinned and not public.is_group_admin(old.group_id) then
    raise exception 'only admins can pin topics' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger discussions_guard before update on public.discussions
  for each row execute function public.guard_discussion_update();

-- Each event gets its own album.
create function public.handle_new_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.albums (group_id, created_by, title, event_id)
  values (new.group_id, new.created_by, new.title, new.id);
  return new;
end;
$$;

create trigger events_add_album after insert on public.events
  for each row execute function public.handle_new_event();

-- A reply in a discussion bumps its activity and follows the topic for the author.
create function public.handle_discussion_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.discussion_id is null then
    return new;
  end if;
  update public.discussions set last_activity_at = new.created_at where id = new.discussion_id;
  insert into public.discussion_follows (group_id, discussion_id, user_id, last_read_at)
  values (new.group_id, new.discussion_id, new.author_id, new.created_at)
  on conflict (discussion_id, user_id) do update set last_read_at = excluded.last_read_at;
  return new;
end;
$$;

create trigger comments_discussion_activity after insert on public.comments
  for each row execute function public.handle_discussion_reply();

-- A new topic is followed by its creator.
create function public.handle_new_discussion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.discussion_follows (group_id, discussion_id, user_id, last_read_at)
  values (new.group_id, new.id, new.created_by, new.created_at)
  on conflict do nothing;
  return new;
end;
$$;

create trigger discussions_follow_creator after insert on public.discussions
  for each row execute function public.handle_new_discussion();

-- ---------------------------------------------------------------------------
-- Privileges: revoke everything, grant back only client-writable columns.
-- Server-only columns (link_preview, photo_prompt_sent_at, media status and
-- Mux ids, last_activity_at) are written by triggers or server code paths
-- added in their milestones.
-- ---------------------------------------------------------------------------

revoke all on
  public.posts, public.post_tags, public.events, public.event_rsvps, public.albums,
  public.media, public.discussions, public.comments, public.reactions, public.discussion_follows
from anon, authenticated;

grant select, delete on public.posts to authenticated;
grant insert (group_id, kind, body, place, link_url, event_id, album_id, share_id) on public.posts to authenticated;
grant update (body, place, link_url, event_id, album_id) on public.posts to authenticated;

grant select, insert (group_id, post_id, user_id), delete on public.post_tags to authenticated;

grant select, delete on public.events to authenticated;
grant insert (group_id, title, description, location, starts_at, ends_at, all_day, timezone) on public.events to authenticated;
grant update (title, description, location, starts_at, ends_at, all_day, timezone) on public.events to authenticated;

grant select, delete on public.event_rsvps to authenticated;
grant insert (group_id, event_id, status) on public.event_rsvps to authenticated;
grant update (status) on public.event_rsvps to authenticated;

grant select, delete on public.albums to authenticated;
grant insert (group_id, title) on public.albums to authenticated;
grant update (title, cover_media_id) on public.albums to authenticated;

grant select, delete on public.media to authenticated;
grant insert (group_id, album_id, post_id, kind, storage_path, bytes, width, height, taken_at) on public.media to authenticated;
grant update (album_id, post_id, taken_at) on public.media to authenticated;

grant select, delete on public.discussions to authenticated;
grant insert (group_id, title, body, event_id) on public.discussions to authenticated;
grant update (title, body, event_id, pinned, resolved_at) on public.discussions to authenticated;

grant select, delete on public.comments to authenticated;
grant insert (group_id, post_id, event_id, media_id, discussion_id, parent_id, body) on public.comments to authenticated;
grant update (body, deleted_at) on public.comments to authenticated;

grant select, delete on public.reactions to authenticated;
grant insert (group_id, emoji, post_id, comment_id, media_id, discussion_id) on public.reactions to authenticated;

grant select, delete on public.discussion_follows to authenticated;
grant insert (group_id, discussion_id, muted, last_read_at) on public.discussion_follows to authenticated;
grant update (muted, last_read_at) on public.discussion_follows to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.posts enable row level security;
alter table public.post_tags enable row level security;
alter table public.events enable row level security;
alter table public.event_rsvps enable row level security;
alter table public.albums enable row level security;
alter table public.media enable row level security;
alter table public.discussions enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
alter table public.discussion_follows enable row level security;

-- posts: members read; authors write; author or admin deletes
create policy "members read" on public.posts for select to authenticated
  using (public.is_group_member(group_id));
create policy "members create own" on public.posts for insert to authenticated
  with check (public.is_group_member(group_id) and author_id = (select auth.uid()));
create policy "author updates" on public.posts for update to authenticated
  using (author_id = (select auth.uid()) and public.is_group_member(group_id))
  with check (author_id = (select auth.uid()) and public.is_group_member(group_id));
create policy "author or admin deletes" on public.posts for delete to authenticated
  using (author_id = (select auth.uid()) or public.is_group_admin(group_id));

-- post_tags: the post's author tags; author, the tagged person or an admin removes
create policy "members read" on public.post_tags for select to authenticated
  using (public.is_group_member(group_id));
create policy "post author tags" on public.post_tags for insert to authenticated
  with check (
    public.is_group_member(group_id)
    and exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid()))
  );
create policy "author, tagged person or admin removes" on public.post_tags for delete to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_group_admin(group_id)
    or exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid()))
  );

-- events: members read and create; creator or admin edits and deletes
create policy "members read" on public.events for select to authenticated
  using (public.is_group_member(group_id));
create policy "members create own" on public.events for insert to authenticated
  with check (public.is_group_member(group_id) and created_by = (select auth.uid()));
create policy "creator or admin updates" on public.events for update to authenticated
  using (public.is_group_member(group_id) and (created_by = (select auth.uid()) or public.is_group_admin(group_id)))
  with check (public.is_group_member(group_id));
create policy "creator or admin deletes" on public.events for delete to authenticated
  using (created_by = (select auth.uid()) or public.is_group_admin(group_id));

-- event_rsvps: members read; each member manages only their own answer
create policy "members read" on public.event_rsvps for select to authenticated
  using (public.is_group_member(group_id));
create policy "own rsvp" on public.event_rsvps for insert to authenticated
  with check (public.is_group_member(group_id) and user_id = (select auth.uid()));
create policy "own rsvp update" on public.event_rsvps for update to authenticated
  using (user_id = (select auth.uid()) and public.is_group_member(group_id))
  with check (user_id = (select auth.uid()) and public.is_group_member(group_id));
create policy "own rsvp delete" on public.event_rsvps for delete to authenticated
  using (user_id = (select auth.uid()));

-- albums
create policy "members read" on public.albums for select to authenticated
  using (public.is_group_member(group_id));
create policy "members create own" on public.albums for insert to authenticated
  with check (public.is_group_member(group_id) and created_by = (select auth.uid()));
create policy "creator or admin updates" on public.albums for update to authenticated
  using (public.is_group_member(group_id) and (created_by = (select auth.uid()) or public.is_group_admin(group_id)))
  with check (public.is_group_member(group_id));
create policy "creator or admin deletes" on public.albums for delete to authenticated
  using (created_by = (select auth.uid()) or public.is_group_admin(group_id));

-- media
create policy "members read" on public.media for select to authenticated
  using (public.is_group_member(group_id));
create policy "members upload own" on public.media for insert to authenticated
  with check (public.is_group_member(group_id) and uploader_id = (select auth.uid()));
create policy "uploader updates" on public.media for update to authenticated
  using (uploader_id = (select auth.uid()) and public.is_group_member(group_id))
  with check (uploader_id = (select auth.uid()) and public.is_group_member(group_id));
create policy "uploader or admin deletes" on public.media for delete to authenticated
  using (uploader_id = (select auth.uid()) or public.is_group_admin(group_id));

-- discussions
create policy "members read" on public.discussions for select to authenticated
  using (public.is_group_member(group_id));
create policy "members create own" on public.discussions for insert to authenticated
  with check (public.is_group_member(group_id) and created_by = (select auth.uid()));
create policy "creator or admin updates" on public.discussions for update to authenticated
  using (public.is_group_member(group_id) and (created_by = (select auth.uid()) or public.is_group_admin(group_id)))
  with check (public.is_group_member(group_id));
create policy "creator or admin deletes" on public.discussions for delete to authenticated
  using (created_by = (select auth.uid()) or public.is_group_admin(group_id));

-- comments
create policy "members read" on public.comments for select to authenticated
  using (public.is_group_member(group_id));
create policy "members create own" on public.comments for insert to authenticated
  with check (public.is_group_member(group_id) and author_id = (select auth.uid()));
create policy "author updates" on public.comments for update to authenticated
  using (author_id = (select auth.uid()) and public.is_group_member(group_id))
  with check (author_id = (select auth.uid()) and public.is_group_member(group_id));
create policy "author or admin deletes" on public.comments for delete to authenticated
  using (author_id = (select auth.uid()) or public.is_group_admin(group_id));

-- reactions (counts are never shown publicly; the UI decides what to show)
create policy "members read" on public.reactions for select to authenticated
  using (public.is_group_member(group_id));
create policy "members react as themselves" on public.reactions for insert to authenticated
  with check (public.is_group_member(group_id) and user_id = (select auth.uid()));
create policy "own reactions delete" on public.reactions for delete to authenticated
  using (user_id = (select auth.uid()));

-- discussion_follows: private to each user
create policy "own follows" on public.discussion_follows for select to authenticated
  using (user_id = (select auth.uid()) and public.is_group_member(group_id));
create policy "own follow create" on public.discussion_follows for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_group_member(group_id));
create policy "own follow update" on public.discussion_follows for update to authenticated
  using (user_id = (select auth.uid()) and public.is_group_member(group_id))
  with check (user_id = (select auth.uid()) and public.is_group_member(group_id));
create policy "own follow delete" on public.discussion_follows for delete to authenticated
  using (user_id = (select auth.uid()));

-- Trigger functions are never called directly.
revoke execute on function
  public.enforce_comment_parent(),
  public.enforce_tag_member(),
  public.guard_discussion_update(),
  public.handle_new_event(),
  public.handle_discussion_reply(),
  public.handle_new_discussion()
from public, anon, authenticated;
