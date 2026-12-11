import { Settings } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { Logo } from "@/components/brand/logo";
import {
  NotificationsLink,
  NotificationsLinkView,
} from "@/features/notifications/components/notifications-link";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-2 px-4 py-2">
          <Link
            href="/home"
            className="flex min-h-11 items-center rounded-md"
            aria-label="FamilySocial, your groups"
          >
            <Logo className="h-7 w-auto" />
          </Link>
          <div className="flex items-center gap-1">
            <Suspense fallback={<NotificationsLinkView unread={false} />}>
              <NotificationsLink />
            </Suspense>
            <Link
              href="/settings"
              className="flex min-h-11 items-center gap-2 rounded-md px-2 text-muted-foreground hover:text-foreground"
            >
              <Settings className="size-6" strokeWidth={1.75} aria-hidden />
              <span>Settings</span>
            </Link>
          </div>
        </div>
      </header>
      {children}
    </>
  );
}
