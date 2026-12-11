"use client";

import { useActionState } from "react";

import { FormError, SubmitButton } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { createAlbum } from "../actions";

export function NewAlbumForm({ groupId }: { groupId: string }) {
  const [state, action] = useActionState(createAlbum, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="groupId" value={groupId} />
      <Label htmlFor="album-title">Album name</Label>
      <Input id="album-title" name="title" required maxLength={200} />
      <FormError message={state?.ok === false ? state.error : undefined} />
      <SubmitButton size="lg" pendingLabel="Making album…">
        Make album
      </SubmitButton>
    </form>
  );
}
