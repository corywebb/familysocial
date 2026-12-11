"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

type ButtonProps = React.ComponentProps<typeof Button>;

/** Submit button that shows it's working and can't be pressed twice. */
export function SubmitButton({
  children,
  pendingLabel,
  ...props
}: ButtonProps & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || props.disabled} {...props}>
      {pending ? (pendingLabel ?? "Just a moment…") : children}
    </Button>
  );
}

/** Errors always come with an icon and words (brand guide: danger). */
export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-md bg-danger-soft p-3 text-ink"
    >
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />
      <span>{message}</span>
    </p>
  );
}

export function FormSuccess({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p
      role="status"
      className="flex items-center gap-2 rounded-md bg-evergreen-soft p-3 text-ink"
    >
      <CircleCheck className="size-5 shrink-0 text-evergreen" aria-hidden />
      <span>{message}</span>
    </p>
  );
}
