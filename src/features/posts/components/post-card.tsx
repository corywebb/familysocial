import { ConfirmAction } from "@/components/confirm-action";
import { formatDate } from "@/lib/dates";

import { deletePost } from "../actions";
import type { FeedPost } from "../queries";

import { CommentForm } from "./comment-form";
import { LoveButton } from "./love-button";

type Comment = FeedPost["comments"][number];

export function PostCard({
  post,
  groupId,
  userId,
  isAdmin,
  tz,
}: {
  post: FeedPost;
  groupId: string;
  userId: string;
  isAdmin: boolean;
  tz: string;
}) {
  const canDelete = post.authorId === userId || isAdmin;
  const withNames = post.tags.map((t) => t.name).join(", ");
  return (
    <article
      id={`post-${post.id}`}
      aria-label={`Post by ${post.authorName}`}
      className="flex scroll-mt-4 flex-col gap-3 rounded-lg bg-card p-4 shadow-card"
    >
      <header className="flex flex-col">
        <span className="font-semibold">{post.authorName}</span>
        <span className="text-[15px] text-muted-foreground">
          {formatDate(post.createdAt, tz)}
          {post.kind === "status" && post.place ? ` · at ${post.place}` : ""}
          {withNames ? ` · with ${withNames}` : ""}
        </span>
      </header>
      {post.body && (
        <p className="text-[17px] break-words whitespace-pre-wrap">
          {post.body}
        </p>
      )}
      <div className="flex flex-wrap items-start gap-2">
        <LoveButton groupId={groupId} postId={post.id} loved={post.loved} />
      </div>

      {post.comments.length > 0 && (
        <ul className="flex flex-col gap-3 border-t border-border pt-3">
          {post.comments.map((c) => (
            <li key={c.id} className="flex flex-col gap-2">
              <CommentBody c={c} tz={tz} />
              {c.replies.length > 0 && (
                <ul className="ml-4 flex flex-col gap-2 border-l-2 border-linen pl-3">
                  {c.replies.map((r) => (
                    <li key={r.id}>
                      <CommentBody c={r} tz={tz} />
                    </li>
                  ))}
                </ul>
              )}
              <details className="ml-4">
                <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-semibold">
                  Reply to {c.authorName}
                </summary>
                <CommentForm
                  groupId={groupId}
                  postId={post.id}
                  parentId={c.id}
                  label={`Reply to ${c.authorName}`}
                />
              </details>
            </li>
          ))}
        </ul>
      )}

      <CommentForm groupId={groupId} postId={post.id} label="Write a comment" />

      {canDelete && (
        <ConfirmAction
          action={deletePost}
          fields={{ groupId, postId: post.id }}
          label="Delete post"
          variant="ghost"
          confirm={{
            message:
              "Delete this post and its comments? It stays in any other groups you shared it with. This can't be undone.",
            confirmLabel: "Delete post",
          }}
        />
      )}
    </article>
  );
}

function CommentBody({
  c,
  tz,
}: {
  c: Pick<Comment, "authorName" | "body" | "createdAt">;
  tz: string;
}) {
  return (
    <div className="flex flex-col rounded-md bg-linen p-3">
      <span className="text-[15px] font-semibold">
        {c.authorName}{" "}
        <span className="font-normal text-muted-foreground">
          · {formatDate(c.createdAt, tz)}
        </span>
      </span>
      <p className="break-words whitespace-pre-wrap">{c.body}</p>
    </div>
  );
}
