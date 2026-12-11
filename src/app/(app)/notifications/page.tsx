import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import {
  Card,
  PageColumn,
  PageSkeleton,
  PageTitle,
  SectionTitle,
} from "@/components/page";
import { Button } from "@/components/ui/button";
import { getMyProfile } from "@/features/groups/queries";
import { markAllRead } from "@/features/notifications/actions";
import { listNotifications } from "@/features/notifications/queries";
import { newThingsLine } from "@/features/notifications/schema";
import { requireUserOrRedirect } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Notifications />
    </Suspense>
  );
}

async function Notifications() {
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(supabase, "/notifications");
  const [groups, me] = await Promise.all([
    listNotifications(supabase, userId),
    getMyProfile(supabase, userId),
  ]);
  const tz = me?.timezone ?? "UTC";
  const anyUnread = groups.some((g) => g.items.some((i) => i.unread));

  return (
    <PageColumn>
      <PageTitle>Notifications</PageTitle>
      {anyUnread && (
        <form action={markAllRead}>
          <Button type="submit" variant="outline" size="lg" className="w-full">
            Mark all as read
          </Button>
        </form>
      )}
      {groups.length === 0 && (
        <p className="text-ink-muted">
          Nothing yet. When someone in your groups shares something, you&apos;ll
          see it here.
        </p>
      )}
      {groups.map((g) => {
        const unread = g.items.filter((i) => i.unread).length;
        return (
          <section
            key={g.groupId}
            aria-labelledby={`n-${g.groupId}`}
            className="flex flex-col gap-3"
          >
            <SectionTitle id={`n-${g.groupId}`}>{g.name}</SectionTitle>
            {unread > 0 && (
              <p className="text-ink-muted">{newThingsLine(unread, g.name)}</p>
            )}
            <Card className="p-0">
              <ul className="divide-y divide-line">
                {g.items.map((n) => (
                  <li key={n.id}>
                    <Link
                      href={n.href}
                      className="flex min-h-11 items-start gap-3 px-4 py-3 hover:bg-linen"
                    >
                      <span
                        aria-hidden
                        className={`mt-2 size-2.5 shrink-0 rounded-full ${n.unread ? "bg-marigold" : "bg-transparent"}`}
                      />
                      <span className="flex flex-col">
                        <span className={n.unread ? "font-medium" : undefined}>
                          {n.text}
                          {n.unread && <span className="sr-only"> (new)</span>}
                        </span>
                        <span className="text-ink-muted">
                          {formatDate(n.createdAt, tz)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        );
      })}
    </PageColumn>
  );
}
