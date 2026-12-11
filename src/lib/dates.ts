/** "Dec 10, 2026" in the viewer's time zone. */
export function formatDate(iso: string, timeZone = "UTC") {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone,
  }).format(new Date(iso));
}
