import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ConfirmAction } from "@/components/confirm-action";
import { PageColumn, PageSkeleton, SectionTitle } from "@/components/page";
import { deleteGroup } from "@/features/groups/actions";
import { RenameGroupForm } from "@/features/groups/components/rename-group-form";
import { getGroup } from "@/features/groups/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Group settings" };

export default function GroupSettingsPage({
  params,
}: PageProps<"/g/[groupId]/settings">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GroupSettings params={params} />
    </Suspense>
  );
}

async function GroupSettings({
  params,
}: Pick<PageProps<"/g/[groupId]/settings">, "params">) {
  const { groupId } = await params;
  const supabase = await createClient();
  const group = await getGroup(supabase, groupId);
  if (!group || group.role === "member") notFound();

  return (
    <PageColumn>
      <section aria-labelledby="name" className="flex flex-col gap-3">
        <SectionTitle id="name">Group name</SectionTitle>
        <RenameGroupForm groupId={group.id} name={group.name} />
      </section>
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
