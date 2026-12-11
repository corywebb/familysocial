"use client";

import { useActionState, useEffect, useState } from "react";

import { FormError, FormSuccess, SubmitButton } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ActionState } from "@/lib/action-state";

type Props = {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  displayName?: string | null;
  /** Saved zone, or null to use this device's. */
  timezone?: string | null;
  next?: string;
  submitLabel: string;
  showTimezone?: boolean;
};

function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function ProfileForm({
  action,
  displayName,
  timezone,
  next,
  submitLabel,
  showTimezone = false,
}: Props) {
  const [state, formAction] = useActionState(action, null);
  const [zone, setZone] = useState(timezone ?? "UTC");
  const [zones, setZones] = useState<string[]>([]);

  // Time zone comes from the device on first run; the list is only built on the client.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- reading browser-only APIs once on mount */
    if (!timezone) setZone(deviceTimeZone());
    if (showTimezone) setZones(Intl.supportedValuesOf("timeZone"));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [timezone, showTimezone]);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {next && <input type="hidden" name="next" value={next} />}
      <div className="flex flex-col gap-2">
        <Label htmlFor="displayName">Your name</Label>
        <Input
          id="displayName"
          name="displayName"
          autoComplete="name"
          required
          maxLength={60}
          defaultValue={displayName ?? ""}
          placeholder="Grandma Rose"
        />
        <p className="text-[15px] text-muted-foreground">
          This is how your family will see you.
        </p>
      </div>
      {showTimezone ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="timezone">Time zone</Label>
          <select
            id="timezone"
            name="timezone"
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            className="h-11 rounded-md border border-input bg-card px-3 text-base"
          >
            {(zones.includes(zone) ? zones : [zone, ...zones]).map((z) => (
              <option key={z} value={z}>
                {z.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <p className="text-[15px] text-muted-foreground">
            Dates and event times are shown in this time zone.
          </p>
        </div>
      ) : (
        <input type="hidden" name="timezone" value={zone} />
      )}
      <FormError message={state?.ok === false ? state.error : undefined} />
      <FormSuccess message={state?.ok ? state.message : undefined} />
      <SubmitButton size="lg">{submitLabel}</SubmitButton>
    </form>
  );
}
