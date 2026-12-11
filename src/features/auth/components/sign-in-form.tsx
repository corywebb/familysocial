"use client";

import { useActionState, useState } from "react";

import { FormError, SubmitButton } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { requestCode, verifyCode } from "../actions";

export function SignInForm({ next }: { next: string }) {
  const [sent, sendCode] = useActionState(requestCode, null);
  const [verified, checkCode] = useActionState(verifyCode, null);
  const [editingEmail, setEditingEmail] = useState(false);

  const email = sent?.ok ? sent.data?.email : undefined;

  if (!email || editingEmail) {
    return (
      <form
        action={(fd) => {
          setEditingEmail(false);
          sendCode(fd);
        }}
        className="flex flex-col gap-4"
      >
        <input type="hidden" name="next" value={next} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Your email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            defaultValue={email}
            placeholder="name@example.com"
          />
          <p className="text-[15px] text-muted-foreground">
            We&apos;ll email you a 6-digit code. No password needed.
          </p>
        </div>
        <FormError message={sent?.ok === false ? sent.error : undefined} />
        <SubmitButton size="lg" pendingLabel="Sending…">
          Email me a code
        </SubmitButton>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <form action={checkCode} className="flex flex-col gap-4">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="code">Enter the code we sent to {email}</Label>
          <Input
            id="code"
            name="code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9 ]*"
            maxLength={7}
            required
            autoFocus
            className="text-center text-2xl tracking-[0.3em]"
          />
          <p className="text-[15px] text-muted-foreground">
            It can take a minute to arrive. Check your spam folder too. You can
            also tap the button in the email.
          </p>
        </div>
        <FormError
          message={verified?.ok === false ? verified.error : undefined}
        />
        <SubmitButton size="lg" pendingLabel="Checking…">
          Sign in
        </SubmitButton>
      </form>
      <form action={sendCode}>
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <SubmitButton
          variant="ghost"
          className="w-full"
          pendingLabel="Sending…"
        >
          Send a new code
        </SubmitButton>
      </form>
      <Button variant="ghost" onClick={() => setEditingEmail(true)}>
        Use a different email
      </Button>
    </div>
  );
}
