"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { FormError, FormSuccess, SubmitButton } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { createPost } from "../actions";

type Option = { id: string; name: string };

export function Composer({
  groupId,
  groups,
  members,
}: {
  groupId: string;
  groups: Option[];
  members: Option[];
}) {
  const [state, action] = useActionState(createPost, null);
  const [kind, setKind] = useState<"post" | "status">("post");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  const others = groups.filter((g) => g.id !== groupId);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="kind" value={kind} />

      <fieldset className="flex gap-2">
        <legend className="sr-only">What are you sharing</legend>
        {(["post", "status"] as const).map((k) => (
          <label
            key={k}
            className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-md border border-input px-3 font-semibold has-checked:border-evergreen has-checked:bg-evergreen-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input
              type="radio"
              name="kindChoice"
              value={k}
              checked={kind === k}
              onChange={() => setKind(k)}
              className="sr-only"
            />
            {k === "post" ? "Post" : "Status"}
          </label>
        ))}
      </fieldset>

      <Label htmlFor="post-body">
        {kind === "post" ? "What's new?" : "What are you up to?"}
      </Label>
      <textarea
        id="post-body"
        name="body"
        required
        maxLength={10000}
        rows={3}
        className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-[17px]"
      />

      {kind === "status" && (
        <>
          <Label htmlFor="post-place">Where (optional)</Label>
          <Input id="post-place" name="place" maxLength={200} />
          {members.length > 0 && (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 font-semibold">With (optional)</legend>
              {members.map((m) => (
                <label key={m.id} className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    name="tags"
                    value={m.id}
                    className="size-5"
                  />
                  {m.name}
                </label>
              ))}
            </fieldset>
          )}
        </>
      )}

      {others.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
            Share with more groups
          </summary>
          <fieldset className="flex flex-col gap-1">
            <legend className="sr-only">Groups to share with</legend>
            {groups.map((g) => (
              <label key={g.id} className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  name="targets"
                  value={g.id}
                  defaultChecked={g.id === groupId}
                  disabled={g.id === groupId}
                  className="size-5"
                />
                {g.name}
                {g.id === groupId && (
                  <span className="text-muted-foreground"> (this group)</span>
                )}
              </label>
            ))}
          </fieldset>
        </details>
      )}

      <FormError message={state?.ok === false ? state.error : undefined} />
      <FormSuccess message={state?.ok ? state.message : undefined} />
      <SubmitButton size="lg" pendingLabel="Sharing…">
        Share
      </SubmitButton>
    </form>
  );
}
