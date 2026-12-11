import { Pin, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageColumn, PageSkeleton, PageTitle } from "@/components/page";
import { listTopics } from "@/features/discussions/queries";
import { getGroup, getMyProfile } from "@/features/groups/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Discussions" };

export default function DiscussionsPage(
  props: PageProps<"/g/[groupId]/discussions">,
) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Discussions {...props} />
    </Suspense>
  );
}

async function Discussions({ params }: PageProps<"/g/[groupId]/discussions">) {
  const { groupId } = await params;
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(
    supabase,
    `/g/${groupId}/discussions`,
  );
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();
  const [topics, me] = await Promise.all([
    listTopics(supabase, group.id, userId),
    getMyProfile(supabase, userId),
  ]);
  const tz = me?.timezone ?? "UTC";

  return (
    <PageColumn>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle as="h2">Discussions</PageTitle>
        <Link
          href={`/g/${group.id}/discussions/new`}
          className="flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 font-semibold text-primary-foreground"
        >
          <Plus className="size-5" aria-hidden /> New topic
        </Link>
      </div>

      {topics.length === 0 ? (
        <div className="flex flex-col gap-2 rounded-lg bg-linen p-4">
          <p className="font-semibold">No topics yet</p>
          <p className="text-muted-foreground">
            Start a topic to plan something together or ask the group a
            question.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {topics.map((t) => (
            <li key={t.id}>
              <Link
                href={`/g/${group.id}/discussions/${t.id}`}
                className="flex min-h-11 flex-col gap-1 rounded-lg bg-card p-4 shadow-card hover:bg-muted"
              >
                <span className="flex items-start gap-2">
                  {t.unread > 0 && (
                    <span
                      aria-hidden
                      data-testid="unread-dot"
                      className="mt-2 size-2.5 shrink-0 rounded-full bg-marigold"
                    />
                  )}
                  <span className="flex-1 text-[17px] font-semibold break-words">
                    {t.title}
                  </span>
                  {t.pinned && (
                    <Pin
                      className="mt-1 size-5 shrink-0 text-muted-foreground"
                      aria-label="Pinned"
                    />
                  )}
                </span>
                <span className="text-[15px] text-muted-foreground">
                  {t.resolved && "Resolved · "}
                  {t.replyCount} {t.replyCount === 1 ? "reply" : "replies"}
                  {t.unread > 0 && ` · ${t.unread} new`} · active{" "}
                  {formatDate(t.lastActivityAt, tz)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageColumn>
  );
}
