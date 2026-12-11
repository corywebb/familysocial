"use client";

import { useEffect, useState } from "react";

import { FormError, FormSuccess } from "@/components/form";
import { Button } from "@/components/ui/button";

import { removePushSubscription, savePushSubscription } from "../actions";

type Status = "loading" | "unsupported" | "denied" | "off" | "on";

function keyToBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

/** Registers the service worker and turns push on or off for this device. */
export function PushToggle() {
  const [status, setStatus] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    let cancelled = false;
    async function check(): Promise<Status> {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !publicKey
      )
        return "unsupported";
      if (Notification.permission === "denied") return "denied";
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      return sub ? "on" : "off";
    }
    check()
      .catch((): Status => "unsupported")
      .then((s) => {
        if (!cancelled) setStatus(s);
      });
    return () => {
      cancelled = true;
    };
  }, [publicKey]);

  async function turnOn() {
    setBusy(true);
    setError(undefined);
    setMessage(undefined);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyToBytes(publicKey!),
      });
      const result = await savePushSubscription(sub.toJSON());
      if (!result?.ok) {
        await sub.unsubscribe();
        setError(result?.error);
        return;
      }
      setStatus("on");
      setMessage(result.message);
    } catch {
      setError("We couldn't turn on notifications. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setError(undefined);
    setMessage(undefined);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setStatus("off");
      setMessage("Notifications are off for this device.");
    } finally {
      setBusy(false);
    }
  }

  if (status === "loading") return null;
  if (status === "unsupported")
    return (
      <p className="text-ink-muted">
        This browser can&apos;t show notifications. On iPhone, add FamilySocial
        to your Home Screen first, then open it from there.
      </p>
    );
  if (status === "denied")
    return (
      <p className="text-ink-muted">
        Notifications are blocked for this site. You can allow them in your
        browser settings.
      </p>
    );

  return (
    <div className="flex flex-col gap-3">
      {status === "on" ? (
        <Button variant="outline" size="lg" onClick={turnOff} disabled={busy}>
          Turn off notifications on this device
        </Button>
      ) : (
        <Button size="lg" onClick={turnOn} disabled={busy}>
          Turn on notifications
        </Button>
      )}
      <FormError message={error} />
      <FormSuccess message={message} />
    </div>
  );
}
