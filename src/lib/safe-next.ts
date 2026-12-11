/**
 * Where to send someone after sign-in. Only same-site paths are allowed, so a
 * crafted link can't bounce a signed-in user to another site.
 */
export function safeNextPath(
  next: string | null | undefined,
  fallback = "/home",
) {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\"))
    return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  try {
    const url = new URL(next, "http://x");
    if (url.origin !== "http://x") return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
