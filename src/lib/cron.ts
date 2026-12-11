import "server-only";

import { timingSafeEqual } from "node:crypto";

/** True when the request carries `Bearer CRON_SECRET`. Constant-time compare. */
export function cronAuthorized(header: string | null) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
