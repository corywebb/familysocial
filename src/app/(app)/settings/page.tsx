import type { Metadata } from "next";
import { Suspense } from "react";

import {
  PageColumn,
  PageTitle,
  SectionTitle,
  Skeleton,
} from "@/components/page";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import { getMyProfile } from "@/features/groups/queries";
import { NotifySettingsForm } from "@/features/notifications/components/notify-settings-form";
import { PushToggle } from "@/features/notifications/components/push-toggle";
import { listMyNotifySettings } from "@/features/notifications/queries";
import { updateProfile } from "@/features/profiles/actions";
import { ProfileForm } from "@/features/profiles/components/profile-form";
import { requireUserOrRedirect } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <PageColumn>
      <PageTitle>Settings</PageTitle>
      <section aria-labelledby="profile" className="flex flex-col gap-4">
        <SectionTitle id="profile">Your profile</SectionTitle>
        <Suspense fallback={<Skeleton className="h-56 w-full" />}>
          <Profile />
        </Suspense>
      </section>
      <section aria-labelledby="notifications" className="flex flex-col gap-4">
        <SectionTitle id="notifications">Notifications</SectionTitle>
        <PushToggle />
        <Suspense fallback={<Skeleton className="h-56 w-full" />}>
          <GroupNotifySettings />
        </Suspense>
      </section>
      <section aria-labelledby="account" className="flex flex-col gap-4">
        <SectionTitle id="account">Account</SectionTitle>
        <form action={signOut}>
          <Button type="submit" variant="outline" size="lg" className="w-full">
            Sign out
          </Button>
        </form>
      </section>
    </PageColumn>
  );
}

async function Profile() {
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(supabase, "/settings");
  const profile = await getMyProfile(supabase, userId);
  return (
    <ProfileForm
      action={updateProfile}
      displayName={profile?.display_name}
      timezone={profile?.timezone}
      submitLabel="Save"
      showTimezone
    />
  );
}

async function GroupNotifySettings() {
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(supabase, "/settings");
  const groups = await listMyNotifySettings(supabase, userId);
  if (!groups.length) return null;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-ink-muted">
        Choose how much you hear from each group.
      </p>
      {groups.map((g) => (
        <NotifySettingsForm key={g.groupId} {...g} />
      ))}
    </div>
  );
}
