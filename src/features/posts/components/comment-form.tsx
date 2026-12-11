"use client";

import { useActionState, useEffect, useId, useRef } from "react";

import { FormError, SubmitButton } from "@/components/form";
import { Label } from "@/components/ui/label";

import { addComment } from "../actions";

export function CommentForm({
  groupId,
  postId,
  parentId,
  label,
}: {
  groupId: string;
  postId: string;
  parentId?: string;
  label: string;
}) {
  const [state, action] = useActionState(addComment, null);
  const ref = useRef<HTMLFormElement>(null);
  const id = useId();
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="flex flex-col gap-2">
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="postId" value={postId} />
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <Label htmlFor={id} className="sr-only">
        {label}
      </Label>
      <textarea
        id={id}
        name="body"
        required
        maxLength={10000}
        rows={2}
        placeholder={label}
        className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-[17px]"
      />
      <FormError message={state?.ok === false ? state.error : undefined} />
      <SubmitButton variant="outline" pendingLabel="Sending…">
        {parentId ? "Reply" : "Comment"}
      </SubmitButton>
    </form>
  );
}
