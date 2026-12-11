"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { FormError, SubmitButton } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import { postReply } from "../actions";
import { textareaClass } from "./topic-form";

export function ReplyComposer({
  groupId,
  discussionId,
  parentId,
  label = "Write a reply",
}: {
  groupId: string;
  discussionId: string;
  parentId?: string;
  label?: string;
}) {
  const [state, action] = useActionState(postReply, null);
  const formRef = useRef<HTMLFormElement>(null);
  const id = `reply-${parentId ?? "topic"}`;
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-2">
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="discussionId" value={discussionId} />
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <Label htmlFor={id}>{label}</Label>
      <textarea
        id={id}
        name="body"
        required
        maxLength={10000}
        className={textareaClass}
      />
      <FormError message={state?.ok === false ? state.error : undefined} />
      <SubmitButton size="lg">Post reply</SubmitButton>
    </form>
  );
}

/** A "Reply" button that opens a composer under one reply. */
export function InlineReply(props: {
  groupId: string;
  discussionId: string;
  parentId: string;
  authorName: string;
}) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Button
        type="button"
        variant="ghost"
        className="min-h-11 self-start px-3"
        onClick={() => setOpen(true)}
      >
        Reply
      </Button>
    );
  return (
    <div className="flex flex-col gap-2">
      <ReplyComposer {...props} label={`Reply to ${props.authorName}`} />
      <Button
        type="button"
        variant="ghost"
        className="min-h-11"
        onClick={() => setOpen(false)}
      >
        Cancel
      </Button>
    </div>
  );
}
