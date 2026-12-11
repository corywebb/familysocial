import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageColumn, PageSkeleton, PageTitle } from "@/components/page";
import { TopicForm } from "@/features/discussions/components/topic-form";
import { getGroup } from "@/features/groups/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New topic" };

export default function NewTopicPage(
  props: PageProps<"/g/[groupId]/discussions/new">,
) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewTopic {...props} />
    </Suspense>
  );
}

async function NewTopic({ params }: PageProps<"/g/[groupId]/discussions/new">) {
  const { groupId } = await params;
  const supabase = await createClient();
  await requireUserOrRedirect(supabase, `/g/${groupId}/discussions/new`);
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();
  return (
    <PageColumn>
      <PageTitle as="h2">New topic</PageTitle>
      <TopicForm groupId={group.id} />
    </PageColumn>
  );
}
