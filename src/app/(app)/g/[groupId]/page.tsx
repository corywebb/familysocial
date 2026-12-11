import { UserPlus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  Card,
  PageColumn,
  PageSkeleton,
  SectionTitle,
} from "@/components/page";
import { buttonVariants } from "@/components/ui/button";
import {
  getGroup,
  getMyProfile,
  listMembers,
  listMyGroups,
} from "@/features/groups/queries";
import { Composer } from "@/features/posts/components/composer";
import { PostCard } from "@/features/posts/components/post-card";
import { listFeed } from "@/features/posts/queries";
import { decodeCursor } from "@/features/posts/schema";
import { OnThisDay } from "@/features/search/components/on-this-day";
import { listOnThisDay } from "@/features/search/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default function GroupFeedPage(props: PageProps<"/g/[groupId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Feed {...props} />
    </Suspense>
  );
}

async function Feed({ params, searchParams }: PageProps<"/g/[groupId]">) {
  const [{ groupId }, query] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(supabase, `/g/${groupId}`);
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();

  const cursor = decodeCursor(query.before);
  const [feed, groups, members, me] = await Promise.all([
    listFeed(supabase, group.id, userId, cursor),
    listMyGroups(supabase, userId),
    listMembers(supabase, group.id),
    getMyProfile(supabase, userId),
  ]);
  const tz = me?.timezone ?? "UTC";
  const memories = cursor ? [] : await listOnThisDay(supabase, group.id, tz);
  const isAdmin = group.role !== "member";

  return (
    <PageColumn>
      <OnThisDay groupId={group.id} memories={memories} tz={tz} />
      {!cursor && (
        <section aria-labelledby="share" className="flex flex-col gap-3">
          <SectionTitle id="share">Share with {group.name}</SectionTitle>
          <Card>
            <Composer
              groupId={group.id}
              groups={groups.map((g) => ({ id: g.id, name: g.name }))}
              members={members
                .filter((m) => m.userId !== userId)
                .map((m) => ({ id: m.userId, name: m.name }))}
            />
          </Card>
        </section>
      )}

      {feed.posts.length === 0 && !cursor ? (
        <Card className="flex flex-col gap-3 bg-linen shadow-none">
          <p className="text-[19px] leading-[26px] font-semibold">
            Nothing shared yet
          </p>
          <p className="text-muted-foreground">
            Write the first post above. Everything shows up here, newest first.
          </p>
          {isAdmin && (
            <Link
              href={`/g/${group.id}/members`}
              className={buttonVariants({ size: "lg", className: "mt-1" })}
            >
              <UserPlus aria-hidden /> Invite family
            </Link>
          )}
        </Card>
      ) : (
        <section aria-label="Feed" className="flex flex-col gap-4">
          {feed.posts.map((p) => (
            <PostCard
              key={p.id}
              post={p}
              groupId={group.id}
              userId={userId}
              isAdmin={isAdmin}
              tz={tz}
            />
          ))}
          {feed.nextCursor && (
            <Link
              href={`/g/${group.id}?before=${feed.nextCursor}`}
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              Older posts
            </Link>
          )}
          {cursor && (
            <Link
              href={`/g/${group.id}`}
              className={buttonVariants({ variant: "ghost", size: "lg" })}
            >
              Back to newest
            </Link>
          )}
        </section>
      )}
    </PageColumn>
  );
}
