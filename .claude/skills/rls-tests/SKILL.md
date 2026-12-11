---
name: rls-tests
description: Use when writing or extending familysocial's cross-group isolation tests (tests/rls) for any table, RPC or storage path. Proves members of one group can never read or change another group's data.
---

# Cross-group isolation tests

Group isolation is the product's core promise. Every table, RPC and storage path gets a test suite in `tests/rls/<table>.test.ts`, run by `pnpm test:rls` against local Supabase with real user sessions (never the service role for assertions).

## Fixture world (tests/rls/fixtures.ts)

Created fresh per test file with the admin client, then each actor signs in to get its own client:

| Actor | Membership |
| --- | --- |
| `ownerA` | owner of group A |
| `memberA` | member of group A |
| `ownerB` | owner of group B |
| `both` | member of A and B |
| `outsider` | signed in, no groups |
| `anon` | not signed in |
| `formerA` | was in A, removed during the test |

Helpers: `createWorld()`, `clientFor(actor)`, `seedRow(table, values)` (admin insert), `removeMember(groupId, userId)`.

## Required cases per table

1. **Read:** `memberA` sees A's rows and none of B's; `outsider` and `anon` see nothing; `both` sees both.
2. **Insert into another group:** `memberA` inserting with `group_id = B` fails.
3. **Impersonation:** inserting with someone else's `author_id` fails.
4. **Cross-group parent:** inserting a child in A that points at a parent in B fails (`enforce_same_group`).
5. **Update:** `memberA` can't update B's rows, can't update other members' rows (unless the policy allows admins), and can't change `group_id`.
6. **Delete:** non-author non-admin delete fails; admin delete in own group works; admin of A can't delete in B.
7. **Removal:** after `removeMember(A, formerA)`, `formerA` reads nothing from A.

For RPCs (e.g. `search_content`, `accept_invite`): call with group ids the caller doesn't belong to and assert no rows / an error. Expired, revoked and over-used invite tokens must fail.

For storage: `memberA` can upload to and download from `A/...`, can't list, read or write `B/...`; `outsider` gets nothing; signed URLs are only minted by server code after a membership check.

## Template

```ts
import { describe, it, expect, beforeAll } from 'vitest'
import { createWorld, clientFor, seedRow, removeMember, type World } from './fixtures'

describe('discussions isolation', () => {
  let w: World
  let discA: { id: string }
  let discB: { id: string }

  beforeAll(async () => {
    w = await createWorld()
    discA = await seedRow('discussions', { group_id: w.groupA, created_by: w.ownerA.id, title: 'A topic' })
    discB = await seedRow('discussions', { group_id: w.groupB, created_by: w.ownerB.id, title: 'B topic' })
  })

  it('members only read their own group', async () => {
    const { data } = await clientFor(w.memberA).from('discussions').select('id')
    expect(data?.map((r) => r.id)).toEqual([discA.id])
  })

  it('outsider and anon read nothing', async () => {
    for (const actor of [w.outsider, w.anon]) {
      const { data } = await clientFor(actor).from('discussions').select('id')
      expect(data ?? []).toHaveLength(0)
    }
  })

  it('cannot insert into another group', async () => {
    const { error } = await clientFor(w.memberA)
      .from('discussions')
      .insert({ group_id: w.groupB, created_by: w.memberA.id, title: 'sneaky' })
    expect(error).not.toBeNull()
  })

  it('cannot impersonate an author', async () => {
    const { error } = await clientFor(w.memberA)
      .from('discussions')
      .insert({ group_id: w.groupA, created_by: w.ownerA.id, title: 'fake' })
    expect(error).not.toBeNull()
  })

  it('cannot move a row to another group', async () => {
    const { error } = await clientFor(w.ownerA).from('discussions').update({ group_id: w.groupB }).eq('id', discA.id)
    expect(error).not.toBeNull()
  })

  it('removed members lose access immediately', async () => {
    await removeMember(w.groupA, w.formerA.id)
    const { data } = await clientFor(w.formerA).from('discussions').select('id')
    expect(data ?? []).toHaveLength(0)
  })
})
```

Note: Supabase returns success with zero affected rows (not an error) when an update/delete policy filters every row out. For those cases, assert the row is unchanged by re-reading it with the admin client.
