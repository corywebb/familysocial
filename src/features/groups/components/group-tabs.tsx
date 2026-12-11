"use client";

import { cn } from "cn";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function GroupTabs({
  groupId,
  isAdmin,
}: {
  groupId: string;
  isAdmin: boolean;
}) {
  const pathname = usePathname();
  const base = `/g/${groupId}`;
  const tabs = [
    { href: base, label: "Feed" },
    { href: `${base}/events`, label: "Events" },
    { href: `${base}/albums`, label: "Albums" },
    { href: `${base}/discussions`, label: "Discussions" },
    { href: `${base}/timeline`, label: "Look back" },
    { href: `${base}/members`, label: "Members" },
    ...(isAdmin ? [{ href: `${base}/settings`, label: "Settings" }] : []),
  ];
  return (
    <nav aria-label="Group sections">
      <ul className="flex flex-wrap gap-x-1">
        {tabs.map((t) => {
          const active =
            t.href === base
              ? pathname === t.href
              : pathname === t.href || pathname.startsWith(`${t.href}/`);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center border-b-2 px-3 font-semibold",
                  active
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
