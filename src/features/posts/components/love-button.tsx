"use client";

import { Heart } from "lucide-react";
import { useActionState, useOptimistic, startTransition } from "react";

import { FormError } from "@/components/form";
import { Button } from "@/components/ui/button";

import { toggleReaction } from "../actions";

/** Only you see that you loved something; there are no public counts. */
export function LoveButton({
  groupId,
  postId,
  loved,
}: {
  groupId: string;
  postId: string;
  loved: boolean;
}) {
  const [state, action] = useActionState(toggleReaction, null);
  const [shown, setShown] = useOptimistic(loved);
  return (
    <form
      action={(fd) => {
        startTransition(() => {
          setShown(!shown);
          action(fd);
        });
      }}
    >
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="postId" value={postId} />
      <Button type="submit" variant="ghost" aria-pressed={shown}>
        <Heart
          aria-hidden
          className={shown ? "fill-current text-primary" : undefined}
        />
        {shown ? "Loved" : "Love"}
      </Button>
      <FormError message={state?.ok === false ? state.error : undefined} />
    </form>
  );
}
