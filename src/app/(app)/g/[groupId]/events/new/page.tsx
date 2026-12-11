import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageColumn, PageSkeleton, PageTitle } from "@/components/page";
import { EventForm } from "@/features/events/components/event-form";
import { getGroup, getMyProfile } from "@/features/groups/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Add an event" };

export default function NewEventPage(
  props: PageProps<"/g/[groupId]/events/new">,
) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewEvent {...props} />
    </Suspense>
  );
}

async function NewEvent({ params }: PageProps<"/g/[groupId]/events/new">) {
  const { groupId } = await params;
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(
    supabase,
    `/g/${groupId}/events/new`,
  );
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();
  const me = await getMyProfile(supabase, userId);

  return (
    <PageColumn>
      <PageTitle as="h2">Add an event</PageTitle>
      <EventForm groupId={group.id} timeZone={me?.timezone ?? "UTC"} />
    </PageColumn>
  );
}
