import { formatBytes, type StorageLevel } from "../schema";

export function StorageMeter({
  used,
  limit,
  level,
  isOwner,
}: {
  used: number;
  limit: number;
  level: StorageLevel;
  isOwner: boolean;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-card p-4 shadow-card">
      <p id="storage-label" className="font-semibold">
        Storage: {formatBytes(used)} of {formatBytes(limit)} used
      </p>
      <div
        role="meter"
        aria-labelledby="storage-label"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-3 w-full overflow-hidden rounded-full bg-linen"
      >
        <div
          className={
            level === "ok"
              ? "h-full bg-evergreen"
              : level === "near"
                ? "h-full bg-marigold"
                : "h-full bg-danger"
          }
          style={{ width: `${pct}%` }}
        />
      </div>
      {level !== "ok" &&
        (isOwner ? (
          <p>
            {level === "full"
              ? "Your group is out of storage, so new uploads are paused. Nothing is deleted. Upgrade to keep adding photos and videos."
              : "Your group is nearly out of storage. Upgrade for more room."}
          </p>
        ) : (
          <p className="text-muted-foreground">
            {level === "full"
              ? "This group is out of storage. The group owner can add more."
              : "This group is nearly out of storage."}
          </p>
        ))}
    </div>
  );
}
