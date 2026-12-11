"use client";

import { useActionState } from "react";

import { FormError, SubmitButton } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { createTopic } from "../actions";

export const textareaClass =
  "min-h-32 w-full rounded-md border border-input bg-card px-3 py-2 text-[17px] placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring";

export function TopicForm({ groupId }: { groupId: string }) {
  const [state, action] = useActionState(createTopic, null);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="groupId" value={groupId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="topic-title">Title</Label>
        <Input
          id="topic-title"
          name="title"
          required
          maxLength={200}
          className="text-[17px]"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="topic-body">Details (optional)</Label>
        <textarea
          id="topic-body"
          name="body"
          maxLength={10000}
          className={textareaClass}
        />
      </div>
      <FormError message={state?.ok === false ? state.error : undefined} />
      <SubmitButton size="lg">Start topic</SubmitButton>
    </form>
  );
}
