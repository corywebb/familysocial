import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ConfirmAction } from "@/components/confirm-action";
import {
  PageColumn,
  PageSkeleton,
  PageTitle,
  SectionTitle,
} from "@/components/page";
import {
  followTopic,
  muteTopic,
  pinTopic,
  resolveTopic,
} from "@/features/discussions/actions";
import { MarkRead } from "@/features/discussions/components/mark-read";
import { ReplyComposer } from "@/features/discussions/components/reply-composer";
import { Thread } from "@/features/discussions/components/thread";
import { getTopic } from "@/features/discussions/queries";
import { getGroup, getMyProfile } from "@/features/groups/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Topic" };

type Props = PageProps<"/g/[groupId]/discussions/[discussionId]">;

export default function TopicPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Topic {...props} />
    </Suspense>
  );
}

async function Topic({ params }: Props) {
  const { groupId, discussionId } = await params;
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(
    supabase,
    `/g/${groupId}/discussions/${discussionId}`,
  );
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();
  const [topic, me] = await Promise.all([
    getTopic(supabase, group.id, discussionId, userId),
    getMyProfile(supabase, userId),
  ]);
  if (!topic) notFound();
  const tz = me?.timezone ?? "UTC";
  const isAdmin = group.role !== "member";
  const canResolve = isAdmin || topic.createdBy === userId;
  const fields = { groupId: group.id, discussionId: topic.id };

  return (
    <PageColumn>
      <MarkRead
        groupId={group.id}
        discussionId={topic.id}
        replyCount={topic.replyCount}
      />
      <Link
        href={`/g/${group.id}/discussions`}
        className="-ml-1 flex min-h-11 items-center gap-1 self-start rounded-md pr-2 text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-6" aria-hidden /> All topics
      </Link>

      <header className="flex flex-col gap-2">
        <PageTitle as="h2">{topic.title}</PageTitle>
        <p className="text-[15px] text-muted-foreground">
          Started by {topic.createdByName} on {formatDate(topic.createdAt, tz)}
          {topic.pinned && " · Pinned"}
          {topic.resolved && " · Resolved"}
        </p>
        {topic.body && (
          <p className="text-[17px] break-words whitespace-pre-wrap">
            {topic.body}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {topic.follow === "none" ? (
          <ConfirmAction
            action={followTopic}
            fields={{ ...fields, value: "on" }}
            label="Follow"
            size="lg"
          />
        ) : (
          <ConfirmAction
            action={followTopic}
            fields={{ ...fields, value: "off" }}
            label="Stop following"
            size="lg"
            variant="ghost"
          />
        )}
        <ConfirmAction
          action={muteTopic}
          fields={{ ...fields, value: topic.follow === "muted" ? "off" : "on" }}
          label={topic.follow === "muted" ? "Unmute" : "Mute"}
          size="lg"
          variant="ghost"
        />
        {isAdmin && (
          <ConfirmAction
            action={pinTopic}
            fields={{ ...fields, value: topic.pinned ? "off" : "on" }}
            label={topic.pinned ? "Unpin" : "Pin to top"}
            size="lg"
          />
        )}
        {canResolve && (
          <ConfirmAction
            action={resolveTopic}
            fields={{ ...fields, value: topic.resolved ? "off" : "on" }}
            label={topic.resolved ? "Reopen" : "Mark resolved"}
            size="lg"
          />
        )}
      </div>

      <section aria-labelledby="replies" className="flex flex-col gap-3">
        <SectionTitle id="replies">
          {topic.replyCount} {topic.replyCount === 1 ? "reply" : "replies"}
        </SectionTitle>
        <Thread
          nodes={topic.thread}
          groupId={group.id}
          discussionId={topic.id}
          timeZone={tz}
        />
        <ReplyComposer groupId={group.id} discussionId={topic.id} />
      </section>
    </PageColumn>
  );
}
