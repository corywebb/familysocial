import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12">
      <Logo className="h-12 w-auto self-start" />
      <h1 className="font-display text-[44px] leading-[48px] font-semibold tracking-tight">
        Your family&apos;s place to keep what matters.
      </h1>
      <p className="text-muted-foreground">
        Share photos, plan get-togethers and talk things over, seen only by the
        people you invite.
      </p>
      <Link href="/sign-in" className={buttonVariants({ size: "lg" })}>
        Sign in
      </Link>
      <p className="text-[15px] text-muted-foreground">
        New here? Sign in with your email and we&apos;ll set you up.
      </p>
    </main>
  );
}
