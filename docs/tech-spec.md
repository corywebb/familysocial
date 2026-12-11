# familysocial — MVP Tech Spec

> "familysocial" is a working name. Product context: [product-brief.md](./product-brief.md).
> Status: draft, 2026-12-04. Updated 2026-12-10 for M1 (auth, groups, invites as built).

## 1. Goal and scope

Build a mobile-first web app where any user can create private groups (a family, an extended family, a team, a church group). Each group has its own feed, status updates, events with RSVPs, albums, threaded discussions and search. **Only members of a group can see that group's content.**

The MVP is done when a family of 5, then a family of 17, can stop using their group text. Everything not needed for that is out of scope (see section 11).

End-to-end encryption is **not** part of the MVP. Data is protected by authentication plus row-level security in Postgres and private storage buckets.

## 2. Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js (App Router), TypeScript, React Server Components + Server Actions | Known stack; server-first keeps secrets and access checks on the server |
| Hosting | Vercel (app, cron, `after()` background work) | Zero-ops deploys and preview environments |
| Database | Supabase Postgres with Row Level Security | Group isolation enforced in the database, not just the app |
| Auth | Supabase Auth: email 6-digit code (the email also has a one-tap link), Google, Apple; phone OTP later | Phone OTP needs an SMS provider (Twilio) and per-message cost, so it comes after the pilot |
| File storage | Supabase Storage, one private bucket `media`, paths prefixed by `group_id` | Storage policies reuse the same membership check as tables |
| Video | Mux (direct uploads, signed playback) | Handles iPhone HEVC/MOV transcoding and adaptive playback. Fallback: store originals in Supabase Storage and play them directly |
| Images | Originals in Storage + Supabase image transformations for thumbnails | No separate image pipeline to run |
| UI | Tailwind CSS + shadcn/ui, lucide icons | Fast, accessible primitives |
| Validation | Zod on every Server Action and route handler input | One schema shared by forms and server |
| Email | Resend + React Email | Invites, weekly digest |
| Push | Web Push (VAPID) via `web-push`; PWA manifest + service worker | iOS supports push for PWAs added to the home screen |
| Billing | Stripe Checkout, Customer Portal, webhooks | Owner pays per group |
| Search | Postgres full-text search (`tsvector` + GIN), `pg_trgm` for fuzzy names | No extra service; RLS applies to search too |
| Testing | Vitest (unit + RLS integration against local Supabase), Playwright (e2e, mobile viewport) | Isolation is tested, not assumed |
| Tooling | pnpm, ESLint, Prettier, Supabase CLI, generated DB types | |

## 3. Architecture

```
Browser / installed PWA
   │  RSC pages, Server Actions, route handlers (Next.js on Vercel)
   │     ├─ Supabase client created per request with the user's session (RLS applies)
   │     ├─ Service-role client ONLY in webhooks + cron (server-only module)
   │     └─ after(): notification fan-out, link-preview fetch
   ├─► Supabase: Postgres (RLS), Auth, Storage (private bucket)
   ├─► Mux: direct video upload → webhook → playback id
   ├─► Stripe: checkout → webhook → group plan
   └─► Resend / Web Push
Vercel Cron → /api/cron/* (photo prompts hourly, digest weekly)
```

Principles:

1. **The database is the security boundary.** Every read and write from a user request goes through a Supabase client carrying that user's JWT, so RLS decides access. App-level checks are a second layer, not the only one.
2. **Every content row carries `group_id`.** Comments, reactions, media, RSVPs included. This keeps every RLS policy a single membership check with no joins through parent rows.
3. **Server-first.** Pages are Server Components; mutations are Server Actions. Client components only for interactivity (composer, uploader, infinite scroll, viewer).
4. **Chronological, no algorithm.** Feeds sort by `created_at desc`.

## 4. Data model

All tables: `id uuid primary key default gen_random_uuid()`, `created_at timestamptz default now()`, `updated_at` where rows are editable. All foreign keys to groups `on delete cascade`.

### Identity and groups

| Table | Key columns | Notes |
| --- | --- | --- |
| `profiles` | `id` (= `auth.users.id`), `display_name`, `avatar_path`, `timezone` | Visible to users who share at least one group |
| `groups` | `name`, `type` (`family` \| `general`), `cover_path`, `owner_id`, `plan` (`free` \| `paid`), `storage_limit_bytes`, `member_limit` | |
| `group_members` | `group_id`, `user_id`, `role` (`owner` \| `admin` \| `member`), `notify_level` (`all` \| `highlights` \| `off`), `digest` bool, `joined_at` | PK (`group_id`, `user_id`). Exactly one owner per group |
| `group_invites` | `group_id`, `token_hash`, `created_by`, `role`, `expires_at`, `max_uses`, `use_count`, `revoked_at` | Raw token only in the link; DB stores a SHA-256 hash |

### Content

| Table | Key columns | Notes |
| --- | --- | --- |
| `posts` | `group_id`, `author_id`, `kind` (`post` \| `status`), `body`, `place`, `link_url`, `link_preview` jsonb, `event_id?`, `album_id?`, `share_id`, `search` tsvector | `share_id` groups the copies made by "post to several groups" |
| `post_tags` | `group_id`, `post_id`, `user_id` | People tagged in a status ("with Sadie and Lucy") |
| `events` | `group_id`, `created_by`, `title`, `description`, `location`, `starts_at`, `ends_at`, `all_day`, `timezone`, `photo_prompt_sent_at`, `search` | |
| `event_rsvps` | `group_id`, `event_id`, `user_id`, `status` (`going` \| `maybe` \| `no`) | PK (`event_id`, `user_id`) |
| `albums` | `group_id`, `title`, `event_id?` (unique), `created_by`, `cover_media_id?`, `search` | Each event gets one album automatically |
| `media` | `group_id`, `uploader_id`, `album_id?`, `post_id?`, `kind` (`image` \| `video`), `storage_path`, `mux_upload_id?`, `mux_asset_id?`, `mux_playback_id?`, `status` (`uploading` \| `processing` \| `ready` \| `failed`), `width`, `height`, `duration_s`, `bytes`, `taken_at` | `taken_at` from EXIF / file date drives the timeline |
| `discussions` | `group_id`, `created_by`, `title`, `body`, `event_id?`, `pinned`, `resolved_at`, `last_activity_at`, `search` | Topic threads outside the feed |
| `comments` | `group_id`, `author_id`, `post_id?`, `event_id?`, `media_id?`, `discussion_id?`, `parent_id?`, `body`, `deleted_at`, `search` | Check constraint: exactly one subject FK is set. `parent_id` makes threads; UI nests replies 2 levels deep, deeper replies flatten under the second level |
| `reactions` | `group_id`, `user_id`, `emoji`, `post_id?` / `comment_id?` / `media_id?` / `discussion_id?` | Exactly one target; unique per user + target + emoji |
| `discussion_follows` | `group_id`, `discussion_id`, `user_id`, `muted` bool, `last_read_at` | Drives unread counts and follow/mute |

### Notifications and billing

| Table | Key columns | Notes |
| --- | --- | --- |
| `notifications` | `user_id`, `group_id`, `type`, `actor_id`, `subject` jsonb, `read_at` | In-app list; users only see their own |
| `push_subscriptions` | `user_id`, `endpoint`, `p256dh`, `auth`, `user_agent` | |
| `group_subscriptions` | `group_id`, `stripe_customer_id`, `stripe_subscription_id`, `price_id`, `status`, `current_period_end` | Written only by the Stripe webhook (service role) |
| `group_storage_usage` (view) | `group_id`, `bytes_used` | Sum of `media.bytes` |

Plan limits (free member cap, storage tiers, prices) live in `src/lib/plans.ts` as config. Values are open questions in the brief; use placeholders until decided.

## 5. Access control

### Helper functions (SQL, `security definer`, `stable`, `set search_path = ''`)

- `public.is_group_member(gid uuid) returns boolean` — `auth.uid()` has a row in `group_members` for `gid`.
- `public.group_role(gid uuid) returns text` — the caller's role or null.
- `public.is_group_admin(gid uuid) returns boolean` — role in (`owner`, `admin`).
- `public.shares_group_with(uid uuid) returns boolean` — for reading other users' profiles.

### Policy pattern (every content table)

| Action | Rule |
| --- | --- |
| select | `is_group_member(group_id)` |
| insert | `is_group_member(group_id) and author_id/uploader_id/user_id = auth.uid()`, plus subject rows must be in the same `group_id` (enforced by a trigger that compares the parent's `group_id`) |
| update | own rows only (`author_id = auth.uid()`), and still a member; `group_id` is immutable (trigger) |
| delete | own rows, or `is_group_admin(group_id)` |

Groups and membership:

- `groups`: members select; any authenticated user inserts (becomes owner via trigger); admins update; owner deletes.
- `group_members`: members select their group's roster; joining happens only through the `accept_invite(token)` RPC; admins remove members and change roles (not the owner's); a member can delete their own row (leave).
- `group_invites`: admins only.
- `profiles`: select own or `shares_group_with(id)`; update own.
- `groups` select also allows `owner_id = auth.uid()` so `insert … returning` works before the owner's membership row (added by an after-insert trigger) is visible. Owners can't leave, so this never widens access.
- **Column grants.** Each table revokes all privileges from `anon`/`authenticated` and grants back only what clients may touch: `groups` insert/update `(name, type)`; `group_members` update `(role, notify_level, digest)`; `group_invites` insert `(group_id, token_hash, role, expires_at, max_uses)`, update `(revoked_at)`; `profiles` update `(display_name, timezone)`. `owner_id`, `created_by` default to `auth.uid()`; plan and limit columns are service-role only.
- `group_members` updates pass a `guard_member_update` trigger: only admins change roles, never to or from `owner`; members change only their own notification settings. A partial unique index enforces one owner per group.
- `invite_preview(token)` (security definer, callable by `anon`) returns a status (`ok`, `not_found`, `revoked`, `expired`, `used_up`) and, only when `ok`, the group name, inviter's name and member count, for the `/join` page.
- `accept_invite(token)` raises `not_signed_in`, `invite_invalid` or `group_full` (when `groups.member_limit` is set; null means no limit until M8). Re-accepting as an existing member is a no-op.

### Storage

- Bucket `media` is private. Object path: `{group_id}/{media_id}/{filename}`.
- Policy on `storage.objects`: select / insert allowed when `is_group_member(((storage.foldername(name))[1])::uuid)`.
- Uploads go through a Server Action that checks quota and returns a signed upload URL. Reads use short-lived signed URLs or transformation URLs generated server-side.
- Mux assets use signed playback; tokens are minted server-side after a membership check.

### Rules for code

- The service-role key lives only in `src/lib/supabase/admin.ts` (`import 'server-only'`) and is used only by webhooks and cron handlers.
- Cron handlers that act for users (e.g., photo prompts) only read and notify; they never return content to a caller.
- Leaving or being removed from a group ends access immediately because every check is live. Past posts remain (default; revisit with the open question).
- Every new table ships with RLS enabled, policies, and cross-group tests in the same PR.

## 6. Key flows

### Create group and invite

1. User creates a group → trigger inserts the owner `group_members` row.
2. Admin creates an invite → server generates a random 32-byte token (base64url), stores its SHA-256 hash, returns `https://app/join/{token}` once. Defaults: member role, 30 days, unlimited uses. Admins see active links (who made them, uses, expiry) and can turn them off.
3. Share via the native share sheet (`navigator.share`, covers SMS/iMessage) or copy link. Sending invites by email (Resend) comes with the email work in M7.
4. `/join/{token}` (no-referrer, noindex): shows `invite_preview`. If signed out → `/sign-in?next=/join/{token}`, then back. `accept_invite(token)` validates hash, expiry, revocation and uses, and inserts the membership.

### Sign-in

1. `/sign-in`: email → Supabase sends a 6-digit code; the user types it in (works inside an installed PWA, where email links open in another browser). The same email has a "Sign in" button to `/auth/confirm?token_hash=…`.
2. Where to go next travels as `?next=` (code flow) or an httpOnly `fs_next` cookie (link flow), always through `safeNextPath` (same-site paths only).
3. First sign-in with no display name → `/welcome` asks "What should your family call you?" and records the device's time zone.
4. The proxy redirects signed-out requests for `/home`, `/groups`, `/g`, `/settings`, `/welcome` to sign-in. Pages check again and RLS decides access.
5. `/auth/callback` exchanges OAuth codes (Google, Apple) once those providers are enabled.

### Leaving and roles (M1 limits)

- Members leave from the Members tab; admins remove members and switch them between admin and member.
- A removed member who still has an active invite link can rejoin with it. Admins turn links off by hand when that matters (decided 2026-12-10; revisit if it causes trouble).
- The owner can't leave or hand over ownership yet; they can delete the group (Settings, owner only). Ownership transfer is a follow-up.
- Avatars need storage policies outside the group folders, so avatar upload waits for M3; members show an initial for now.

### Post (including post to several groups)

1. Composer: text, photos/videos, link, optional event/album, optional tagged people and place (status).
2. Target picker lists the user's groups; default is the current group.
3. Server Action creates one `posts` row per target with a shared `share_id`. Media are uploaded once into the first group's folder, then copied server-side (Storage `copy`) into each other group's folder, so each group stays self-contained and deleting in one group never affects another.
4. `after()` fetches link previews (with an SSRF guard: http/https only, no private IPs, 5s timeout, 1 MB cap) and fans out notifications.

### Media upload

1. Client picks files (multi-select from camera roll), reads EXIF `DateTimeOriginal` when present.
2. Server Action `requestUpload(groupId, files[])` checks membership + quota, inserts `media` rows (`uploading`), returns signed upload URLs (images) or Mux direct-upload URLs (videos).
3. Client uploads in parallel with progress; resumable for large files.
4. Images: client calls `completeUpload` → status `ready`. Videos: Mux webhook sets `mux_asset_id`, `mux_playback_id`, `duration_s`, status `ready`.
5. Thumbnails come from transformation URLs; Mux provides video posters.

M3 as built (until Mux keys exist): videos use the fallback, stored in the `media` bucket like images (200 MB bucket cap) and played with `<video>` from a signed URL; `src/lib/mux.ts` is the stub boundary. `complete_media_upload` only finalises images, so fallback videos stay `uploading` with their declared `bytes` and are shown once their object exists. `media.id` isn't client-insertable, so the second path segment is a fresh uuid rather than the media id (policies only check the first segment). Grids use transformation URLs only when `SUPABASE_IMAGE_TRANSFORMATIONS=true` (off locally), else the plain signed original. Rows reserve their declared size at insert so in-flight uploads count against the quota; the RPC replaces it with the stored size.

### Events and photo prompt

- Creating an event auto-creates its album. The event page shows details, RSVPs, the event's posts and its album.
- Hourly cron finds events that ended 2–24 hours ago with `photo_prompt_sent_at is null`, notifies members who RSVP'd `going` or `maybe` ("Add your photos from Miles' soccer game"), and sets `photo_prompt_sent_at`.

### Threaded discussions

- Group tab "Discussions" lists topics: pinned first, then by `last_activity_at`, with unread counts from `discussion_follows.last_read_at`.
- Replies are `comments` with `discussion_id` and optional `parent_id`. Posting a reply bumps `last_activity_at` (trigger) and auto-follows the author.
- Topics can be pinned (admins), resolved (creator or admin), linked to an event, followed or muted.

### Search and memories

- Each searchable table has a generated `search tsvector` (English config) + GIN index.
- RPC `search_content(p_group_ids uuid[], p_query text, p_types text[], p_from timestamptz, p_to timestamptz, p_person uuid)` is `security invoker`, so RLS filters results. Returns a union of posts, comments, discussions, events, albums with a snippet (`ts_headline`), type, group, date, and link target.
- Browse: per-group timeline by year → month → events/albums.
- "On this day": items whose `created_at` (or `media.taken_at`) month/day equals today in the viewer's timezone, from previous years; shown as a card at the top of the feed.

### Notifications

- Triggers: new post, mention/tag, comment or reply on your content, reply in a followed discussion, event reminder (24h and 2h before), photo prompt.
- Fan-out runs in `after()` from the Server Action: insert `notifications`, then send Web Push to members whose `notify_level` allows it (`highlights` = mentions, replies to you, events, photo prompts).
- Implementation (M7): `src/features/notifications/` (fan-out via `afterFanout()` with the caller's client; `subject` holds ids only). `/api/cron/push` (every minute, plus a nudge after each fan-out) claims unsent rows with the service role, applies `notify_level`, sends a generic "group name + kind" push and removes 404/410 subscriptions. Discussion replies currently reach the topic starter and the replied-to person only: other followers' `discussion_follows` rows are private under RLS, so reaching them needs a security-definer helper (open item).
- Weekly digest cron (Sunday evening, per user timezone bucket) emails members with `digest = true`: new posts, upcoming events, new albums, active discussions.

### Billing

- Free plan: member and storage caps from `plans.ts`. Hitting a cap shows an upgrade prompt to the owner; uploads are blocked past the storage cap, content is never deleted.
- Owner starts Stripe Checkout for a group; the webhook updates `group_subscriptions` and `groups.plan/storage_limit_bytes`. Customer Portal for changes and cancellation.
- Members never see billing.
- Implementation (M8): `src/lib/stripe.ts` (lazy client; billing UI shows "Billing isn't set up yet" without `STRIPE_SECRET_KEY` + `STRIPE_PRICE_ID`), `src/features/billing/` (owner-only `startCheckout` / `openPortal`, `storageStatus(groupId)` for the uploader, `UpgradePrompt`), `src/app/api/webhooks/stripe/route.ts`. The webhook re-reads the subscription from Stripe on every event (idempotent, order-safe) and maps status to plan: `active`/`trialing`/`past_due` → paid, anything else → free. A late event for an older subscription never downgrades a group with a newer one.
- Free member cap is a placeholder soft cap (owner sees an upgrade prompt on the members screen) and is not written to `groups.member_limit` until pricing is settled (`enforceFreeMemberLimit` in `plans.ts`), so `accept_invite` never blocks a family over a guessed number.

## 7. App structure

```
src/
  app/
    (marketing)/page.tsx            landing
    (auth)/sign-in, auth/confirm (email link), auth/callback (OAuth)
    join/[token]/page.tsx
    (app)/
      home/page.tsx                 combined view across my groups
      groups/new/page.tsx
      g/[groupId]/
        layout.tsx                  group header, tabs, membership guard
        page.tsx                    feed
        events/ , events/[eventId]/
        albums/ , albums/[albumId]/
        discussions/ , discussions/[discussionId]/
        search/page.tsx
        members/page.tsx            roster, invites, roles
        settings/page.tsx           group + billing (owner)
      notifications/page.tsx
      settings/page.tsx             profile, push, digest
      welcome/page.tsx              first-run name + time zone
    api/
      webhooks/stripe/route.ts
      webhooks/mux/route.ts
      cron/photo-prompts/route.ts
      cron/digest/route.ts
  features/<feature>/               queries.ts, actions.ts, schema.ts, components/
  lib/
    supabase/server.ts, client.ts, admin.ts (server-only)
    plans.ts, push.ts, email/, mux.ts, stripe.ts
  components/ui/                    shadcn
supabase/
  migrations/, templates/ (auth emails)
scripts/seed.mts                    local seed world (`pnpm db:seed`)
tests/
  rls/                              Vitest cross-group isolation suites
  e2e/                              Playwright journeys
```

## 8. Non-functional requirements

- **Mobile first.** Designed at 390px wide first; touch targets ≥ 44px; works one-handed.
- **Simple enough for grandparents.** Base font 17px, high contrast (WCAG AA), plain-language labels, no hidden gestures for core actions.
- **Performance.** Feed first contentful paint under 2s on 4G; images lazy-loaded at thumbnail size; infinite scroll in pages of 20.
- **Reliability.** Uploads resumable and retryable; nothing is lost if the app closes mid-upload (rows stay `uploading` and can be resumed or cleaned up after 24h).
- **Privacy.** No ads, no third-party analytics that see content. Product analytics (if any) are event counts only.
- **Observability.** Vercel logs + Sentry for errors.

## 9. Testing strategy

| Layer | What | Tool |
| --- | --- | --- |
| Isolation | For every table and the storage bucket: a member of group A cannot select, insert, update or delete group B's rows; non-members see nothing; removed members lose access immediately | Vitest against local Supabase, real JWTs |
| Unit | Zod schemas, plan-limit logic, EXIF date parsing, link-preview guard | Vitest |
| E2E | Create group → invite → join → post photo → event + RSVP → discussion reply → search finds it, at a 390px viewport | Playwright |
| Manual pilot | Family of 5 uses it for 2 weeks before inviting the extended family | |

CI (GitHub Actions): lint, typecheck, unit, RLS suite (Supabase CLI in CI), e2e on preview deploys.

## 10. Milestones

| # | Milestone | Done when |
| --- | --- | --- |
| M0 | Project setup | Next.js + Supabase local + shadcn + CI + Vercel preview + generated types |
| M1 | Auth, profiles, groups, invites | A user creates a group, invites by link, the invitee joins; RLS suite covers groups/members/invites/profiles |
| M2 | Feed: posts, status, tags, threaded comments, reactions, post to several groups | Chronological feed with all post types; cross-post creates isolated copies |
| M3 | Media + albums | Multi-upload photos and videos, album pages, viewer, storage meter |
| M4 | Events | Create, RSVP, event page with album, calendar list, photo prompt cron |
| M5 | Discussions | Topics, threaded replies, pin/resolve, follow/mute, unread counts |
| M6 | Search, timeline, "On this day" | Search RPC + UI with filters; year/month browse |
| M7 | Notifications + PWA | Installable PWA, Web Push, in-app notifications, per-group levels, weekly digest |
| — | **Pilot: family of 5** | Two weeks of real use; fix what they hit |
| M8 | Billing | Free caps enforced; Stripe checkout, portal, webhook |
| — | **Pilot: extended family of 17** | |

## 11. Out of scope for the MVP

Group-type templates (team, church), printed books, year-in-review, direct messages / real-time chat, AI features, family tree, kids' accounts, legacy/successor controls, full export, organization plan, native app wrappers (Capacitor later), phone-number sign-in, end-to-end encryption.

## 12. Open technical questions

- Mux vs. storing originals: confirm Mux cost at expected video volume before M3.
- Supabase plan: image transformations and storage size need the Pro plan; confirm before M3.
- Do non-installers get a read-only web link or email-only participation? (Product open question; affects auth design.)
- History for new members: full history (current assumption) or join-date onward?
- Retention of a removed member's content (current assumption: stays).
