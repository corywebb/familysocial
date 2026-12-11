---
name: seed-data
description: Use when adding or changing familysocial's local seed data (supabase/seed.sql or scripts/seed.ts) so every feature can be tried with realistic, fictional families and groups.
---

# Seed data

Seed data is fictional. Never use real family names, photos or phone numbers.

## The seed world

| Group | Type | Members | Purpose |
| --- | --- | --- | --- |
| Parker Family | family | 5: Dan (owner), Jen (admin), Ava 17, Owen 14, Ruby 11 | The core family-of-5 use case |
| Parker Extended | family | 17: the five above + grandparents + two uncles' families | Larger family, overlapping members |
| Grace Life Group | general | 10 | Church small group |
| Rookies Softball | general | 12 | Rec-league team |
| Outsider | — | 1 user in no groups | Testing isolation by hand |

All users sign in locally with `<firstname>@example.test` and the password in `.env.local` (`SEED_PASSWORD`). Dan is in all four groups so the group switcher and "post to several groups" can be tried.

## Content to seed

- Past and upcoming events per group with RSVPs (a school play, a soccer game, a graduation, a softball game, a Bible study).
- Albums for past events with placeholder images from `supabase/seed-media/` (generated solid-color or illustrated images checked into the repo, no stock photos of real people).
- Posts spread over the last 3 years so search, the timeline and "On this day" have data; include status posts with tagged people.
- Threaded comments 2–3 levels deep, and 3 discussion topics per group (one pinned, one resolved).
- One post shared to both Parker groups (same `share_id`).

## How

- Users and auth: `scripts/seed.ts` with the admin client (`auth.admin.createUser`), because `seed.sql` can't create auth users cleanly.
- Everything else: inserted by the same script after users exist, using fixed UUIDs so tests and docs can reference them.
- `pnpm db:seed` runs the script; `supabase db reset && pnpm db:seed` gives a clean world.
- Dates are relative to "now" so "On this day" and upcoming events always have data.
