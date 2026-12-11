"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";

import { FormError, SubmitButton } from "@/components/form";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";

type Props = {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  fields: Record<string, string>;
  label: string;
  /** If set, the first tap asks again with this message instead of acting. */
  confirm?: { message: string; confirmLabel: string };
  variant?: "outline" | "ghost" | "destructive" | "default";
  size?: "default" | "lg";
  className?: string;
};

/** A one-button form, with an inline "are you sure" step (no browser dialogs). */
export function ConfirmAction({
  action,
  fields,
  label,
  confirm,
  variant = "outline",
  size = "default",
  className,
}: Props) {
  const [state, formAction] = useActionState(action, null);
  const [asking, setAsking] = useState(false);
  const questionId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  // Move focus into the question when it opens, and back to the button when it closes,
  // so screen-reader and keyboard users hear the question and don't get lost.
  useEffect(() => {
    if (asking) cancelRef.current?.focus();
    else if (wasAsking.current) openerRef.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  const hidden = Object.entries(fields).map(([name, value]) => (
    <input key={name} type="hidden" name={name} value={value} />
  ));

  if (confirm && !asking) {
    return (
      <div className={className}>
        <Button
          ref={openerRef}
          type="button"
          variant={variant}
          size={size}
          className="w-full"
          onClick={() => setAsking(true)}
        >
          {label}
        </Button>
        <FormError message={state?.ok === false ? state.error : undefined} />
      </div>
    );
  }

  return (
    <form
      action={(fd) => {
        setAsking(false);
        formAction(fd);
      }}
      className={className}
    >
      {hidden}
      {confirm ? (
        <div
          role="alertdialog"
          aria-label={label}
          aria-describedby={questionId}
          onKeyDown={(e) => {
            if (e.key === "Escape") setAsking(false);
          }}
          className="flex flex-col gap-3 rounded-md bg-danger-soft p-3"
        >
          <p id={questionId}>{confirm.message}</p>
          <div className="flex flex-wrap gap-2">
            <SubmitButton variant="destructive" className="bg-card">
              {confirm.confirmLabel}
            </SubmitButton>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setAsking(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <SubmitButton variant={variant} size={size} className="w-full">
          {label}
        </SubmitButton>
      )}
      <FormError message={state?.ok === false ? state.error : undefined} />
    </form>
  );
}
