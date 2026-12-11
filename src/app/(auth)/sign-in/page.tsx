import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Logo } from "@/components/brand/logo";
import { FormError } from "@/components/form";
import { Skeleton } from "@/components/page";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { getUserId } from "@/lib/auth";
import { safeNextPath } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-10">
      <Logo className="h-10 w-auto self-start" />
      <h1 className="font-display text-[30px] leading-9 font-semibold">
        Sign in
      </h1>
      <Suspense fallback={<Skeleton className="h-40 w-full" />}>
        <SignInContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SignInContent({
  searchParams,
}: Pick<PageProps<"/sign-in">, "searchParams">) {
  const params = await searchParams;
  const next = safeNextPath(
    typeof params.next === "string" ? params.next : null,
  );

  const supabase = await createClient();
  if (await getUserId(supabase)) redirect(next);

  const joining = next.startsWith("/join/");
  return (
    <>
      {joining && <p>Sign in or create your account to accept the invite.</p>}
      {params.error === "link" && (
        <FormError message="That sign-in link didn't work. It may have expired or been used already. Ask for a new code below." />
      )}
      <SignInForm next={next} />
    </>
  );
}
