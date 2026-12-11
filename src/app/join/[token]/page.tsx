import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Logo } from "@/components/brand/logo";
import { Card, Skeleton } from "@/components/page";
import { buttonVariants } from "@/components/ui/button";
import { JoinForm } from "@/features/invites/components/join-form";
import { getInvitePreview } from "@/features/invites/queries";
import { InviteToken } from "@/features/invites/schema";
import { getUserId } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Invite links are secrets: never index them.
export const metadata: Metadata = {
  title: "You're invited",
  robots: { index: false, follow: false },
};

export default function JoinPage({ params }: PageProps<"/join/[token]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-10">
      <Logo className="h-10 w-auto self-start" />
      <Suspense fallback={<Skeleton className="h-48 w-full" />}>
        <Invite params={params} />
      </Suspense>
    </main>
  );
}

const problems = {
  not_found:
    "This invite link isn't right. Check that you copied all of it, or ask for a new one.",
  revoked:
    "This invite link was turned off. Ask the person who sent it for a new one.",
  expired:
    "This invite link has expired. Ask the person who sent it for a new one.",
  used_up:
    "This invite link has been used as many times as it allows. Ask for a new one.",
} as const;

async function Invite({ params }: Pick<PageProps<"/join/[token]">, "params">) {
  const { token } = await params;
  const supabase = await createClient();
  const preview = InviteToken.safeParse(token).success
    ? await getInvitePreview(supabase, token)
    : null;

  if (!preview || preview.status !== "ok" || !preview.groupId) {
    const message =
      problems[
        preview && preview.status !== "ok" ? preview.status : "not_found"
      ];
    return (
      <>
        <h1 className="font-display text-[30px] leading-9 font-semibold">
          This link doesn&apos;t work
        </h1>
        <p>{message}</p>
        <Link
          href="/"
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          Go to FamilySocial
        </Link>
      </>
    );
  }

  const groupName = preview.groupName ?? "the group";
  const signedIn = Boolean(await getUserId(supabase));

  return (
    <>
      <h1 className="font-display text-[30px] leading-9 font-semibold">
        {preview.inviterName
          ? `${preview.inviterName} invited you`
          : "You're invited"}
      </h1>
      <Card className="flex flex-col gap-1">
        <p className="font-display text-[23px] leading-[30px] font-semibold">
          {groupName}
        </p>
        <p className="text-muted-foreground">
          {preview.memberCount}{" "}
          {preview.memberCount === 1 ? "member" : "members"} · private, only
          people invited can see it
        </p>
      </Card>
      {preview.alreadyMember ? (
        <>
          <p>You&apos;re already in {groupName}.</p>
          <Link
            href={`/g/${preview.groupId}`}
            className={buttonVariants({ size: "lg" })}
          >
            Open {groupName}
          </Link>
        </>
      ) : signedIn ? (
        <JoinForm token={token} groupName={groupName} />
      ) : (
        <>
          <p>
            Sign in with your email to join. If you&apos;re new, that creates
            your account.
          </p>
          <Link
            href={`/sign-in?next=${encodeURIComponent(`/join/${token}`)}`}
            className={buttonVariants({ size: "lg" })}
          >
            Sign in to join
          </Link>
        </>
      )}
    </>
  );
}
