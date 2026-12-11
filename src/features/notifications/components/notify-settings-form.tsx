"use client";

import { useActionState } from "react";

import { FormError, FormSuccess, SubmitButton } from "@/components/form";

import { updateGroupNotifySettings } from "../actions";
import type { NotifyLevel } from "../schema";

const LEVELS: { value: NotifyLevel; label: string; help: string }[] = [
  { value: "all", label: "All", help: "Every new post, comment and event." },
  {
    value: "highlights",
    label: "Highlights",
    help: "Only things about you: tags, replies to you, reminders and photo prompts.",
  },
  {
    value: "off",
    label: "Off",
    help: "No alerts. You can still look here any time.",
  },
];

export function NotifySettingsForm({
  groupId,
  name,
  notifyLevel,
  digest,
}: {
  groupId: string;
  name: string;
  notifyLevel: NotifyLevel;
  digest: boolean;
}) {
  const [state, action] = useActionState(updateGroupNotifySettings, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="groupId" value={groupId} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">{name}</legend>
        {LEVELS.map((l) => (
          <label
            key={l.value}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md p-2 hover:bg-linen"
          >
            <input
              type="radio"
              name="notifyLevel"
              value={l.value}
              defaultChecked={notifyLevel === l.value}
              className="mt-1 size-5 accent-hearth"
            />
            <span>
              <span className="font-medium">{l.label}</span>
              <span className="block text-ink-muted">{l.help}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md p-2 hover:bg-linen">
        <input
          type="checkbox"
          name="digest"
          defaultChecked={digest}
          className="size-5 accent-hearth"
        />
        <span>Weekly email with what&apos;s new</span>
      </label>
      <FormError message={state?.ok === false ? state.error : undefined} />
      <FormSuccess message={state?.ok ? state.message : undefined} />
      <SubmitButton variant="outline" size="lg" pendingLabel="Saving…">
        Save for {name}
      </SubmitButton>
    </form>
  );
}
