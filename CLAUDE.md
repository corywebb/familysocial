# familysocial

Private social networks for families and small groups. Each group has its own feed, events, albums, threaded discussions and search. "familysocial" is a working name.

- Product context: `docs/product-brief.md`
- Technical design (source of truth): `docs/tech-spec.md`. If code and spec disagree, ask before diverging, then update the spec.

## Stack

Next.js (App Router, TypeScript, Server Components + Server Actions) on Vercel · Supabase (Postgres + RLS, Auth, Storage) · Mux for video · Tailwind + shadcn/ui · Zod · Resend · Web Push · Stripe · Vitest + Playwright · pnpm.

## Commands

```bash
pnpm dev                 # Next.js dev server
supabase start           # local Supabase (Docker)
supabase db reset        # re-run migrations + seed
pnpm db:types            # regenerate src/types/database.ts from local DB
pnpm lint && pnpm typecheck
pnpm test                # unit tests (Vitest)
pnpm test:rls            # cross-group isolation tests against local Supabase
pnpm test:e2e            # Playwright, mobile viewport
```

## Non-negotiable rules

1. **Group isolation is enforced by Postgres RLS.** Never rely on app code alone to hide another group's data.
2. **Every content row has `group_id`.** Comments, reactions, media, RSVPs too. Policies use `is_group_member(group_id)` / `is_group_admin(group_id)`.
3. **Every new table or storage path ships with RLS enabled, policies, and tests in `tests/rls/`** in the same change. Use the `db-migration` and `rls-tests` skills.
4. **Service-role key only in `src/lib/supabase/admin.ts`** (`import 'server-only'`), used only by webhooks and cron. User requests always use the per-request client with the user's session.
5. **Validate every Server Action / route input with Zod.** Check the caller is signed in and a member before doing work, even though RLS also checks.
6. **Chronological feeds, no ranking, no public like counts, no ads, no third-party trackers.**
7. **Mobile first.** Build at 390px wide, touch targets ≥ 44px, base font 17px, plain labels. Grandparents must be able to use it.

## Conventions

- Feature code in `src/features/<feature>/`: `schema.ts` (Zod), `queries.ts` (server-only reads), `actions.ts` (Server Actions), `components/`. Routes in `src/app/(app)/g/[groupId]/...` stay thin. See the `feature-slice` skill.
- Server Components by default; `"use client"` only for interactive pieces.
- Database: snake_case; TypeScript: camelCase; generated types from `pnpm db:types`, never hand-written.
- Migrations are append-only; never edit one that has been merged.
- Dates are `timestamptz`; display in the viewer's timezone.
- Media paths: `{group_id}/{media_id}/{filename}` in the private `media` bucket. See the `media-upload` skill.
- Seed data uses fictional families only (see the `seed-data` skill). Never put real family names or photos in fixtures.

## Skills and agents in this repo

| Use | When |
| --- | --- |
| `db-migration` skill | Any schema change: tables, columns, functions, triggers, policies |
| `rls-tests` skill | Writing or extending cross-group isolation tests |
| `feature-slice` skill | Building a new feature end to end (schema → actions → UI → tests) |
| `media-upload` skill | Anything touching photo/video upload, storage, Mux, quotas |
| `seed-data` skill | Adding or changing local seed data |
| `access-control-reviewer` agent | Before finishing any change that touches the DB, storage, Server Actions, route handlers or the service-role client |
| `e2e-tester` agent | After a user-facing flow is built or changed |
| `mobile-ux-reviewer` agent | After building or changing a screen |

## Definition of done

- Lint, typecheck, unit, RLS and relevant e2e tests pass.
- `access-control-reviewer` reports no blocking issues for data-touching changes.
- Works at 390px and at desktop width.
- `docs/tech-spec.md` updated if the design changed.
