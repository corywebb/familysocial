import { cn } from "cn";

import { formatDate } from "@/lib/dates";

import type { ReplyNode } from "../schema";
import { InlineReply } from "./reply-composer";

export function Thread({
  nodes,
  groupId,
  discussionId,
  timeZone,
}: {
  nodes: ReplyNode[];
  groupId: string;
  discussionId: string;
  timeZone: string;
}) {
  if (nodes.length === 0) return null;
  return (
    <ul className="flex flex-col gap-3">
      {nodes.map((n) => (
        <li
          key={n.id}
          className={cn(
            "flex flex-col gap-2",
            n.depth > 0 && "border-l-2 border-border pl-3",
          )}
        >
          <article className="flex flex-col gap-1 rounded-lg bg-card p-3 shadow-card">
            <p className="text-[15px] text-muted-foreground">
              <span className="font-semibold text-foreground">
                {n.authorName}
              </span>{" "}
              · {formatDate(n.createdAt, timeZone)}
            </p>
            <p
              className={cn(
                "text-[17px] break-words whitespace-pre-wrap",
                n.deleted && "text-muted-foreground italic",
              )}
            >
              {n.body}
            </p>
            {!n.deleted && (
              <InlineReply
                groupId={groupId}
                discussionId={discussionId}
                parentId={n.id}
                authorName={n.authorName}
              />
            )}
          </article>
          <Thread
            nodes={n.children}
            groupId={groupId}
            discussionId={discussionId}
            timeZone={timeZone}
          />
        </li>
      ))}
    </ul>
  );
}
