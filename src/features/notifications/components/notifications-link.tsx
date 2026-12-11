import { Bell } from "lucide-react";
import { io } from "next/cache";
import Link from "next/link";

import { getUserId } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { hasUnread } from "../queries";

export function NotificationsLinkView({ unread }: { unread: boolean }) {
  return (
    <Link
      href="/notifications"
      className="relative flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 text-muted-foreground hover:text-foreground"
      aria-label={
        unread ? "Notifications, new things waiting" : "Notifications"
      }
      data-testid="notifications-link"
      data-unread={unread ? "true" : "false"}
    >
      <Bell className="size-6" strokeWidth={1.75} aria-hidden />
      {unread && (
        <span
          aria-hidden
          className="absolute top-2 right-2 size-2.5 rounded-full bg-marigold ring-2 ring-background"
        />
      )}
    </Link>
  );
}

/** Header bell. A marigold dot when something is unread, never a count. */
export async function NotificationsLink() {
  // Per-request: the session client checks token expiry with the clock.
  await io();
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  const unread = userId ? await hasUnread(supabase, userId) : false;
  return <NotificationsLinkView unread={unread} />;
}
