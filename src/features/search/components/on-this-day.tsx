import Link from "next/link";

import { formatDate } from "@/lib/dates";

import type { Memory } from "../queries";
import { postHref } from "../schema";

function yearsAgo(iso: string, now: Date) {
  const n = now.getUTCFullYear() - new Date(iso).getUTCFullYear();
  return n === 1 ? "1 year ago" : `${n} years ago`;
}

/** Marigold "On this day" card. Renders nothing when there are no memories. */
export function OnThisDay({
  groupId,
  memories,
  tz,
  now = new Date(),
}: {
  groupId: string;
  memories: Memory[];
  tz: string;
  now?: Date;
}) {
  if (memories.length === 0) return null;
  return (
    <section
      aria-labelledby="on-this-day"
      className="flex flex-col gap-3 rounded-lg border-l-4 border-marigold bg-card p-4 shadow-card"
    >
      <h2
        id="on-this-day"
        className="font-display text-[23px] leading-[30px] font-semibold"
      >
        On this day
      </h2>
      <ul className="flex flex-col gap-2">
        {memories.map((m) => (
          <li key={`${m.kind}-${m.id}`}>
            <Link
              href={
                m.kind === "post"
                  ? postHref(groupId, m.id, m.at)
                  : `/g/${groupId}/events/${m.id}`
              }
              className="flex min-h-11 flex-col rounded-md bg-linen p-3"
            >
              <span className="text-[15px] text-muted-foreground">
                {yearsAgo(m.at, now)} · {formatDate(m.at, tz)}
                {m.authorName ? ` · ${m.authorName}` : " · Event"}
              </span>
              <span className="line-clamp-3 break-words">{m.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
