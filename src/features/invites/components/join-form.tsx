"use client";

import { useActionState } from "react";

import { FormError, SubmitButton } from "@/components/form";

import { acceptInvite } from "../actions";

export function JoinForm({
  token,
  groupName,
}: {
  token: string;
  groupName: string;
}) {
  const [state, action] = useActionState(acceptInvite, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      <FormError message={state?.ok === false ? state.error : undefined} />
      <SubmitButton size="lg" pendingLabel="Joining…">
        Join {groupName}
      </SubmitButton>
    </form>
  );
}
