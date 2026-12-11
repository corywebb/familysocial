import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ConfirmAction } from "@/components/confirm-action";
import { PageColumn, PageSkeleton, SectionTitle } from "@/components/page";
import { PlanSection } from "@/features/billing/components/plan-section";
import { getBillingOverview } from "@/features/billing/queries";
import { deleteGroup } from "@/features/groups/actions";
import { RenameGroupForm } from "@/features/groups/components/rename-group-form";
import { getGroup, getMyProfile } from "@/features/groups/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Group settings" };

export default function GroupSettingsPage({
  params,
  searchParams,
}: PageProps<"/g/[groupId]/settings">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GroupSettings params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function GroupSettings({
  params,
  searchParams,
}: PageProps<"/g/[groupId]/settings">) {
  const [{ groupId }, query] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(
    supabase,
    `/g/${groupId}/settings`,
  );
  const group = await getGroup(supabase, groupId);
  if (!group || group.role === "member") notFound();

  // Billing is owner-only; admins and members never see it.
  const [billing, me] =
    group.role === "owner"
      ? await Promise.all([
          getBillingOverview(supabase, group.id),
          getMyProfile(supabase, userId),
        ])
      : [null, null];
  const notice =
    query.billing === "success" || query.billing === "cancelled"
      ? query.billing
      : undefined;

  return (
    <PageColumn>
      <section aria-labelledby="name" className="flex flex-col gap-3">
        <SectionTitle id="name">Group name</SectionTitle>
        <RenameGroupForm groupId={group.id} name={group.name} />
      </section>
      {billing && (
        <PlanSection
          groupId={group.id}
          overview={billing}
          timezone={me?.timezone ?? "UTC"}
          notice={notice}
        />
      )}
      {group.role === "owner" && (
        <section aria-labelledby="delete" className="flex flex-col gap-3">
          <SectionTitle id="delete">Delete group</SectionTitle>
          <p className="text-muted-foreground">
            Deleting removes {group.name} and everything shared in it, for
            everyone. This can&apos;t be undone.
          </p>
          <ConfirmAction
            action={deleteGroup}
            fields={{ groupId: group.id }}
            label="Delete group"
            variant="destructive"
            size="lg"
            confirm={{
              message: `Delete ${group.name} for everyone? All of its posts, photos and members' access go away for good.`,
              confirmLabel: `Yes, delete ${group.name}`,
            }}
          />
        </section>
      )}
    </PageColumn>
  );
}
