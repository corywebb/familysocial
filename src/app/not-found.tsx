import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-10">
      <Logo className="h-10 w-auto self-start" />
      <h1 className="font-display text-[30px] leading-9 font-semibold">
        We can&apos;t find that page
      </h1>
      <p>
        It may have been deleted, or you may not be a member of this group
        anymore. If someone meant to share it with you, ask them for a new
        invite link.
      </p>
      <Link href="/home" className={buttonVariants({ size: "lg" })}>
        Go to your groups
      </Link>
    </main>
  );
}
