import type { Metadata } from "next";
import { Suspense } from "react";

import { PageColumn, PageTitle, Skeleton } from "@/components/page";
import { completeWelcome } from "@/features/profiles/actions";
import { ProfileForm } from "@/features/profiles/components/profile-form";
import { getMyProfile } from "@/features/groups/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { safeNextPath } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Welcome" };

export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <PageColumn>
      <PageTitle>Welcome</PageTitle>
      <p>What should your family call you?</p>
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        <WelcomeForm searchParams={searchParams} />
      </Suspense>
    </PageColumn>
  );
}

async function WelcomeForm({
  searchParams,
}: Pick<PageProps<"/welcome">, "searchParams">) {
  const params = await searchParams;
  const next = safeNextPath(
    typeof params.next === "string" ? params.next : null,
  );
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(supabase, "/welcome");
  const profile = await getMyProfile(supabase, userId);

  return (
    <ProfileForm
      action={completeWelcome}
      displayName={profile?.display_name}
      next={next}
      submitLabel="Continue"
    />
  );
}
