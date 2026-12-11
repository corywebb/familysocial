/** "Dec 10, 2026" in the viewer's time zone. */
export function formatDate(iso: string, timeZone = "UTC") {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone,
  }).format(new Date(iso));
}

/** Milliseconds the zone is ahead of UTC at the given instant. */
function zoneOffsetMs(utcMs: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** "2026-12-10T18:30" wall-clock time in `timeZone` → ISO instant (UTC). */
export function zonedLocalToIso(local: string, timeZone = "UTC") {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) throw new Error("Invalid local date-time");
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let utc = guess - zoneOffsetMs(guess, timeZone);
  // Second pass settles times near a daylight-saving change.
  utc = guess - zoneOffsetMs(utc, timeZone);
  return new Date(utc).toISOString();
}

/** ISO instant → "2026-12-10T18:30" in `timeZone`, for <input type="datetime-local">. */
export function isoToZonedLocal(iso: string, timeZone = "UTC") {
  const ms = new Date(iso).getTime();
  const d = new Date(ms + zoneOffsetMs(ms, timeZone));
  return d.toISOString().slice(0, 16);
}

/** "Sat, Dec 12, 6:30 PM" (or without the time for all-day events). */
export function formatEventTime(iso: string, timeZone = "UTC", allDay = false) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(allDay ? {} : { hour: "numeric", minute: "2-digit" }),
    timeZone,
  }).format(new Date(iso));
}
