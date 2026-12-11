import { ChevronRight, Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Card, PageColumn, PageTitle, Skeleton } from "@/components/page";
import { buttonVariants } from "@/components/ui/button";
import { listMyGroups } from "@/features/groups/queries";
import { groupTypeLabel } from "@/features/groups/schema";
import { requireUserOrRedirect } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your groups" };

export default function HomePage() {
  return (
    <PageColumn>
      <PageTitle>Your groups</PageTitle>
      <Suspense
        fallback={
          <>
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </>
        }
      >
        <GroupList />
      </Suspense>
    </PageColumn>
  );
}

async function GroupList() {
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(supabase, "/home");
  const groups = await listMyGroups(supabase, userId);

  if (groups.length === 0) {
    return (
      <Card className="flex flex-col gap-2 bg-linen shadow-none">
        <p className="font-semibold">You&apos;re not in any groups yet.</p>
        <p className="text-muted-foreground">
          Start one for your family, or open the invite link someone sent you.
        </p>
        <StartGroupLink primary />
      </Card>
    );
  }

  return (
    <>
      <form
        action={`/g/${groups[0].id}/search`}
        method="get"
        role="search"
        className="flex gap-2"
      >
        <input type="hidden" name="scope" value="all" />
        <label htmlFor="home-q" className="sr-only">
          Search all my groups
        </label>
        <input
          id="home-q"
          name="q"
          type="search"
          placeholder="Search all my groups"
          maxLength={200}
          className="h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 text-[17px] placeholder:text-muted-foreground"
        />
        <button
          type="submit"
          className={buttonVariants({ size: "lg", variant: "outline" })}
        >
          <Search aria-hidden /> Search
        </button>
      </form>
      <ul className="flex flex-col gap-3" aria-label="Your groups">
        {groups.map((g) => (
          <li key={g.id}>
            <Link
              href={`/g/${g.id}`}
              className="flex min-h-11 items-center gap-3 rounded-lg bg-card p-4 shadow-card hover:bg-linen"
            >
              <span
                aria-hidden
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-hearth-soft font-display text-lg font-semibold text-hearth-ink"
              >
                {g.name.trim().charAt(0).toUpperCase()}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[19px] leading-[26px] font-semibold break-words">
                  {g.name}
                </span>
                <span className="text-[15px] text-muted-foreground">
                  {groupTypeLabel[g.type]} · {g.memberCount}{" "}
                  {g.memberCount === 1 ? "member" : "members"}
                </span>
              </span>
              <ChevronRight
                className="size-6 text-muted-foreground"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
      <StartGroupLink />
    </>
  );
}

function StartGroupLink({ primary = false }: { primary?: boolean }) {
  return (
    <Link
      href="/groups/new"
      className={buttonVariants({
        size: "lg",
        variant: primary ? "default" : "outline",
        className: primary ? "mt-1" : "text-evergreen",
      })}
    >
      <Plus aria-hidden /> Start a group
    </Link>
  );
}
