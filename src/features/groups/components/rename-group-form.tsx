"use client";

import { useActionState } from "react";

import { FormError, FormSuccess, SubmitButton } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { renameGroup } from "../actions";

export function RenameGroupForm({
  groupId,
  name,
}: {
  groupId: string;
  name: string;
}) {
  const [state, action] = useActionState(renameGroup, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="groupId" value={groupId} />
      <Label htmlFor="group-name" className="sr-only">
        Group name
      </Label>
      <Input
        id="group-name"
        name="name"
        required
        maxLength={80}
        defaultValue={name}
      />
      <FormError message={state?.ok === false ? state.error : undefined} />
      <FormSuccess message={state?.ok ? state.message : undefined} />
      <SubmitButton size="lg">Save name</SubmitButton>
    </form>
  );
}
