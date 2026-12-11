import type { Metadata } from "next";

import { PageColumn, PageTitle } from "@/components/page";
import { CreateGroupForm } from "@/features/groups/components/create-group-form";

export const metadata: Metadata = { title: "Start a group" };

// The proxy sends signed-out visitors to sign-in; the action checks again.
export default function NewGroupPage() {
  return (
    <PageColumn>
      <PageTitle>Start a group</PageTitle>
      <p className="text-muted-foreground">
        Only the people you invite can see what&apos;s shared in it.
      </p>
      <CreateGroupForm />
    </PageColumn>
  );
}
