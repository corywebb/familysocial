"use client";

import { useEffect } from "react";

import { markRead } from "../actions";

/** Marks the topic read once it has been shown. */
export function MarkRead({
  groupId,
  discussionId,
  replyCount,
}: {
  groupId: string;
  discussionId: string;
  replyCount: number;
}) {
  useEffect(() => {
    void markRead({ groupId, discussionId });
  }, [groupId, discussionId, replyCount]);
  return null;
}
