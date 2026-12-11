import { ChevronLeft, Search } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/page";
import { GroupTabs } from "@/features/groups/components/group-tabs";
import { getGroup } from "@/features/groups/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default function GroupLayout({
  children,
  params,
}: LayoutProps<"/g/[groupId]">) {
  return (
    <>
      <div className="border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-1 px-4 pt-2">
          <Link
            href="/home"
            className="-ml-1 flex min-h-11 items-center gap-1 self-start rounded-md pr-2 text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="size-6" aria-hidden /> All groups
          </Link>
          <Suspense
            fallback={
              <>
                <Skeleton className="h-9 w-2/3" />
                <Skeleton className="mt-2 h-11 w-1/2" />
              </>
            }
          >
            <GroupHeader params={params} />
          </Suspense>
        </div>
      </div>
      {children}
    </>
  );
}

async function GroupHeader({
  params,
}: Pick<LayoutProps<"/g/[groupId]">, "params">) {
  const { groupId } = await params;
  const supabase = await createClient();
  await requireUserOrRedirect(supabase, `/g/${groupId}`);
  // RLS returns nothing for groups the user isn't in: same 404 as a missing group.
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <h1 className="min-w-0 font-display text-[30px] leading-9 font-semibold break-words">
          {group.name}
        </h1>
        <Link
          href={`/g/${group.id}/search`}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border border-border px-3 font-semibold hover:bg-linen"
        >
          <Search className="size-5" aria-hidden /> Search
        </Link>
      </div>
      <GroupTabs groupId={group.id} isAdmin={group.role !== "member"} />
    </>
  );
}
