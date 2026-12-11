import "server-only";

export type Email = { to: string; subject: string; text: string };

/**
 * Sends through Resend when RESEND_API_KEY is set. Without it (local dev),
 * logs the subject and recipient only, so nothing is lost silently.
 */
export async function sendEmail(email: Email) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[email:dev] to=${email.to} subject="${email.subject}"`);
    return { ok: true as const, dev: true };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "FamilySocial <hello@familysocial.app>",
      to: email.to,
      subject: email.subject,
      text: email.text,
    }),
  });
  return { ok: res.ok, dev: false };
}
