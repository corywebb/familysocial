"use client";

import { Check, Copy, Link2, Share } from "lucide-react";
import { useActionState, useState } from "react";

import { FormError, SubmitButton } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { createInvite } from "../actions";
import { INVITE_TTL_DAYS } from "../schema";

export function InvitePanel({
  groupId,
  groupName,
}: {
  groupId: string;
  groupName: string;
}) {
  const [state, action] = useActionState(createInvite, null);
  const [copied, setCopied] = useState(false);
  const url = state?.ok ? state.data?.url : undefined;
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  async function share() {
    if (!url) return;
    try {
      await navigator.share({
        title: `Join ${groupName}`,
        text: `Join ${groupName} on FamilySocial, our private place for family photos and news.`,
        url,
      });
    } catch {
      // Closing the share sheet is fine.
    }
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // No clipboard (e.g. plain http): select the link so it can be copied by hand.
      const input = document.getElementById(
        "invite-url",
      ) as HTMLInputElement | null;
      input?.focus();
      input?.select();
      return;
    }
    setTimeout(() => setCopied(false), 3000);
  }

  return (
    <div className="flex flex-col gap-3">
      {url ? (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="invite-url">Invite link</Label>
            <Input
              id="invite-url"
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              className="font-mono text-[15px]"
            />
          </div>
          <p className="text-[15px] text-muted-foreground">
            Anyone with this link can join {groupName} for the next{" "}
            {INVITE_TTL_DAYS} days. Send it by text or email to the people you
            want here.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            {canShare && (
              <Button size="lg" onClick={share} className="sm:flex-1">
                <Share aria-hidden /> Share link
              </Button>
            )}
            <Button
              size="lg"
              variant={canShare ? "outline" : "default"}
              onClick={copy}
              className="sm:flex-1"
            >
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
            </Button>
          </div>
        </>
      ) : (
        <form action={action} className="flex flex-col gap-3">
          <input type="hidden" name="groupId" value={groupId} />
          <p className="text-muted-foreground">
            Make a link and send it to your family by text or email. They tap
            it, sign in with their email, and they&apos;re in.
          </p>
          <SubmitButton size="lg" pendingLabel="Making a link…">
            <Link2 aria-hidden /> Create invite link
          </SubmitButton>
        </form>
      )}
      <FormError message={state?.ok === false ? state.error : undefined} />
    </div>
  );
}
