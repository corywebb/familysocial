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

## Getting started (after M0 scaffolding)

```bash
pnpm install
supabase start
supabase db reset
pnpm db:types
pnpm dev
```

Environment variables go in `.env.local` (see `.env.example` once created): Supabase URL and anon key, service-role key (server only), Mux, Stripe, Resend, VAPID keys.

## First prompt for Claude Code

> Read CLAUDE.md and docs/tech-spec.md, then build milestone M0 (project setup) from section 10 of the spec.
