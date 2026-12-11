# familysocial (working name)

Private social networks for families and small groups: a feed, events, albums, threaded discussions and search for each group, visible only to its members.

## Docs

- [Product brief](docs/product-brief.md)
- [MVP tech spec](docs/tech-spec.md)
- [CLAUDE.md](CLAUDE.md): rules and conventions for Claude Code

## Claude Code setup

The skills and agents live in `.claude/`.

- `.claude/skills/`: `db-migration`, `rls-tests`, `feature-slice`, `media-upload`, `seed-data`
- `.claude/agents/`: `access-control-reviewer`, `e2e-tester`, `mobile-ux-reviewer`

## Getting started

Requires Node 24, pnpm (`corepack enable pnpm`), Docker and the Supabase CLI.

```bash
pnpm install
supabase start            # local stack on ports 563xx (Studio: http://127.0.0.1:56323)
cp .env.example .env.local # fill from `supabase status -o env` (API_URL, ANON_KEY, SERVICE_ROLE_KEY)
supabase db reset
pnpm db:seed               # fictional Parker family world (needs SEED_PASSWORD in .env.local)
pnpm db:types
pnpm dev
```

**Signing in locally:** enter an email on `/sign-in`; the 6-digit code lands in Mailpit at http://127.0.0.1:56324 (nothing is really sent). Seeded people use `<firstname>@example.test`: `dan@` owns Parker Family and is in all four groups, `olive@` is in none.

**Hosted Supabase (Vercel previews/production):** set Site URL and redirect URLs (`https://<app>/**`) under Auth > URL Configuration, and paste `supabase/templates/sign-in.html` into both the "Magic link" and "Confirm signup" email templates so emails carry the code.

Local Supabase uses the 563xx port range (not the default 543xx) so it can run next to other local Supabase projects.

Checks: `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm test:rls && pnpm test:e2e` (first e2e run: `pnpm exec playwright install chromium webkit`).
