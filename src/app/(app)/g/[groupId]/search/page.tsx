import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Card, PageColumn, PageSkeleton, PageTitle } from "@/components/page";
import {
  getGroup,
  getMyProfile,
  listMembers,
  listMyGroups,
} from "@/features/groups/queries";
import { SearchResults } from "@/features/search/components/results";
import { SearchForm } from "@/features/search/components/search-form";
import { searchContent } from "@/features/search/queries";
import { parseSearchFilters } from "@/features/search/schema";
import { requireUserOrRedirect } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage(props: PageProps<"/g/[groupId]/search">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SearchView {...props} />
    </Suspense>
  );
}

async function SearchView({
  params,
  searchParams,
}: PageProps<"/g/[groupId]/search">) {
  const [{ groupId }, raw] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(supabase, `/g/${groupId}/search`);
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();

  const filters = parseSearchFilters(raw);
  const [me, members, groups] = await Promise.all([
    getMyProfile(supabase, userId),
    listMembers(supabase, group.id),
    listMyGroups(supabase, userId),
  ]);
  const tz = me?.timezone ?? "UTC";
  const allGroups = filters.scope === "all";
  const groupIds = allGroups ? groups.map((g) => g.id) : [group.id];
  const results = await searchContent(supabase, groupIds, filters, tz);

  return (
    <PageColumn>
      <PageTitle>Search</PageTitle>
      <SearchForm
        action={`/g/${group.id}/search`}
        filters={filters}
        people={members.map((m) => ({ id: m.userId, name: m.name }))}
        allowAllGroups={groups.length > 1}
      />

      {!filters.q ? (
        <Card className="bg-linen shadow-none">
          <p className="text-muted-foreground">
            Look back through posts, comments, events, albums and discussions
            {allGroups ? " in all your groups" : ` in ${group.name}`}. Try a
            name, a place or a word you remember.
          </p>
        </Card>
      ) : results.length === 0 ? (
        <Card className="flex flex-col gap-2 bg-linen shadow-none">
          <p className="text-[19px] leading-[26px] font-semibold" role="status">
            Nothing found for “{filters.q}”
          </p>
          <p className="text-muted-foreground">
            Try fewer words, a different spelling, or clear the filters.
          </p>
        </Card>
      ) : (
        <section aria-label="Results" className="flex flex-col gap-3">
          <p role="status" className="text-muted-foreground">
            {results.length === 50
              ? "Showing the best 50 matches"
              : results.length === 1
                ? "1 match"
                : `${results.length} matches`}
          </p>
          <SearchResults
            results={results}
            tz={tz}
            groupNames={
              allGroups ? new Map(groups.map((g) => [g.id, g.name])) : undefined
            }
          />
        </section>
      )}
    </PageColumn>
  );
}
