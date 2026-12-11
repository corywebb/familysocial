import { createHash, randomBytes } from "node:crypto";

/** A new invite token. Only the hash is stored; the raw token goes in the link. */
export function generateInviteToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashInviteToken(token) };
}

/** Must match the SQL: encode(sha256(convert_to(token, 'UTF8')), 'hex'). */
export function hashInviteToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
