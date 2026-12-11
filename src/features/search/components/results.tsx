import Link from "next/link";

import { formatDate } from "@/lib/dates";

import type { SearchResult } from "../queries";
import { KIND_LABELS } from "../schema";

import { Snippet } from "./snippet";

export function SearchResults({
  results,
  tz,
  groupNames,
}: {
  results: SearchResult[];
  tz: string;
  groupNames?: Map<string, string>;
}) {
  return (
    <ul className="flex flex-col gap-3" aria-label="Search results">
      {results.map((r) => (
        <li key={`${r.kind}-${r.id}`}>
          <Link
            href={r.href}
            className="flex min-h-11 flex-col gap-1 rounded-lg bg-card p-4 shadow-card"
          >
            <span className="text-[15px] font-semibold text-muted-foreground">
              {KIND_LABELS[r.kind] ?? "Item"}
              {groupNames?.get(r.groupId)
                ? ` · ${groupNames.get(r.groupId)}`
                : ""}
            </span>
            {r.title && r.kind !== "album" && (
              <span className="font-semibold break-words">{r.title}</span>
            )}
            <span className="break-words">
              <Snippet value={r.snippet} />
            </span>
            <span className="text-[15px] text-muted-foreground">
              {r.authorName} · {formatDate(r.createdAt, tz)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
