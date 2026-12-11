import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

import type { StorageStatus } from "../queries";

/**
 * Shown when an upload (or invite) hits a cap. Owners get a way to upgrade;
 * everyone else gets a friendly note to tell the owner. Renders nothing when
 * there's room.
 */
export function UpgradePrompt({
  groupId,
  status,
  reason = "storage",
}: {
  groupId: string;
  status: Pick<StorageStatus, "full" | "canManageBilling" | "message"> | null;
  reason?: "storage" | "members";
}) {
  if (!status?.full) return null;
  const message =
    reason === "members"
      ? status.canManageBilling
        ? "This group has reached the free plan's member limit. Upgrade to invite more people."
        : "This group is full. Let the group's owner know."
      : status.message;
  return (
    <div role="status" className="flex flex-col gap-3 rounded-md bg-linen p-4">
      <p>{message}</p>
      {status.canManageBilling && (
        <Link
          href={`/g/${groupId}/settings#plan`}
          className={buttonVariants({ size: "lg", className: "w-full" })}
        >
          See plans
        </Link>
      )}
    </div>
  );
}
