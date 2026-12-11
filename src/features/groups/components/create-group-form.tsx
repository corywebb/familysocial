"use client";

import { useActionState } from "react";

import { FormError, SubmitButton } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { createGroup } from "../actions";

const types = [
  {
    value: "family",
    label: "Family",
    hint: "Parents, kids, grandparents, cousins",
  },
  {
    value: "general",
    label: "Another kind of group",
    hint: "A team, a church group, old friends",
  },
] as const;

export function CreateGroupForm() {
  const [state, action] = useActionState(createGroup, null);
  return (
    <form action={action} className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Group name</Label>
        <Input
          id="name"
          name="name"
          required
          maxLength={80}
          placeholder="The Parker family"
        />
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-semibold">
          What kind of group is it?
        </legend>
        {types.map((t, i) => (
          <label
            key={t.value}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-input bg-card p-3 has-checked:border-primary has-checked:bg-hearth-soft"
          >
            <input
              type="radio"
              name="type"
              value={t.value}
              defaultChecked={i === 0}
              className="mt-1 size-5 accent-primary"
            />
            <span className="flex flex-col">
              <span className="font-semibold">{t.label}</span>
              <span className="text-[15px] text-muted-foreground">
                {t.hint}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <FormError message={state?.ok === false ? state.error : undefined} />
      <SubmitButton size="lg" pendingLabel="Creating…">
        Create group
      </SubmitButton>
    </form>
  );
}
