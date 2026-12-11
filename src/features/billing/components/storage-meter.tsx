import { formatBytes } from "@/lib/plans";

/** Accessible usage bar. Server component. */
export function StorageMeter({
  bytesUsed,
  limitBytes,
  percent,
}: {
  bytesUsed: number;
  limitBytes: number;
  percent: number;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p>
        {formatBytes(bytesUsed)} of {formatBytes(limitBytes)} used
      </p>
      <div
        role="meter"
        aria-label="Storage used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}% used`}
        className="h-3 w-full overflow-hidden rounded-full bg-linen"
      >
        <div
          className={
            percent >= 90 ? "h-full bg-destructive" : "h-full bg-hearth"
          }
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
