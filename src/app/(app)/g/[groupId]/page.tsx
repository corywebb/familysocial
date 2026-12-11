import { UserPlus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Card, PageColumn, PageSkeleton } from "@/components/page";
import { buttonVariants } from "@/components/ui/button";
import { getGroup } from "@/features/groups/queries";
import { createClient } from "@/lib/supabase/server";

export default function GroupFeedPage({ params }: PageProps<"/g/[groupId]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Feed params={params} />
    </Suspense>
  );
}

async function Feed({ params }: Pick<PageProps<"/g/[groupId]">, "params">) {
  const { groupId } = await params;
  const supabase = await createClient();
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();

  // Posts, photos and events arrive in later milestones (M2–M4).
  return (
    <PageColumn>
      <Card className="flex flex-col gap-3 bg-linen shadow-none">
        <p className="text-[19px] leading-[26px] font-semibold">
          Nothing shared yet
        </p>
        <p className="text-muted-foreground">
          Posts, photos and events will show up here, newest first. Sharing
          opens soon.
        </p>
        {group.role !== "member" && (
          <Link
            href={`/g/${group.id}/members`}
            className={buttonVariants({ size: "lg", className: "mt-1" })}
          >
            <UserPlus aria-hidden /> Invite family
          </Link>
        )}
      </Card>
    </PageColumn>
  );
}
