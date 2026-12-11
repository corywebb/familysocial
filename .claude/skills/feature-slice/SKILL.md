---
name: feature-slice
description: Use when building a familysocial feature end to end (e.g. events, discussions, albums, search). Gives the folder layout, Server Action pattern, UI rules and the order of work from schema to tests.
---

# Building a feature slice

## Order of work

1. **Spec:** re-read the feature's part of `docs/tech-spec.md`. List the screens, actions and tables. Note anything unclear and ask before guessing.
2. **Schema:** migration + policies via the `db-migration` skill; isolation tests via the `rls-tests` skill; `pnpm db:types`.
3. **Server code:** `src/features/<feature>/schema.ts`, `queries.ts`, `actions.ts`.
4. **UI:** routes under `src/app/(app)/g/[groupId]/<feature>/`, components in `src/features/<feature>/components/`.
5. **Tests:** unit tests for schemas and logic; hand the user flow to the `e2e-tester` agent.
6. **Review:** `access-control-reviewer` for data access, `mobile-ux-reviewer` for screens.
7. **Docs:** update `docs/tech-spec.md` if the design changed.

## Folder layout

```
src/features/discussions/
  schema.ts        Zod schemas + inferred types (shared by forms and actions)
  queries.ts       import 'server-only'; reads via the per-request Supabase client
  actions.ts       'use server'; mutations
  components/      DiscussionList.tsx, DiscussionThread.tsx, ReplyComposer.tsx ...
```

## Server Action pattern

```ts
'use server'
import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireMember } from '@/lib/auth'
import { notifyDiscussionReply } from '@/lib/notify'

const ReplyInput = z.object({
  groupId: z.string().uuid(),
  discussionId: z.string().uuid(),
  parentId: z.string().uuid().nullable(),
  body: z.string().trim().min(1).max(5000),
})

export async function postReply(input: z.infer<typeof ReplyInput>) {
  const data = ReplyInput.parse(input)
  const supabase = await createClient()
  const user = await requireMember(supabase, data.groupId) // throws if signed out or not a member

  const { data: reply, error } = await supabase
    .from('comments')
    .insert({
      group_id: data.groupId,
      discussion_id: data.discussionId,
      parent_id: data.parentId,
      author_id: user.id,
      body: data.body,
    })
    .select('id')
    .single()
  if (error) return { ok: false as const, error: 'Could not post reply' }

  after(() => notifyDiscussionReply({ groupId: data.groupId, discussionId: data.discussionId, replyId: reply.id, actorId: user.id }))
  revalidatePath(`/g/${data.groupId}/discussions/${data.discussionId}`)
  return { ok: true as const, id: reply.id }
}
```

Rules:

- Return `{ ok, error }` with a friendly message; never leak raw database errors to the UI.
- Never accept `author_id`, `role` or `plan` from the client; derive them on the server.
- Use the per-request client; the admin client is for webhooks and cron only.
- Lists use cursor pagination on `(created_at, id)`, 20 per page.

## UI rules

- Server Components fetch; client components handle interaction and call actions (with `useActionState` / `useOptimistic` where it helps).
- shadcn/ui primitives; lucide icons with text labels on primary actions.
- Design at 390px first; touch targets ≥ 44px; base text 17px; one clear primary action per screen.
- Every list has an empty state that says what to do next ("No events yet. Add the next game or recital.").
- Loading: `loading.tsx` skeletons; errors: `error.tsx` with a retry.
- Dates in the viewer's timezone, relative for recent ("2h ago"), absolute for older.
