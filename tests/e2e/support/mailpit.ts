// Reads sign-in codes from local Supabase's Mailpit inbox. Only works against
// a local stack; suites that need it skip when PLAYWRIGHT_BASE_URL is set.
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:56324";

type Summary = { ID: string; Created: string };

export async function latestSignInCode(email: string, after: Date) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const res = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`,
    );
    const { messages } = (await res.json()) as { messages: Summary[] };
    const fresh = messages
      .filter((m) => new Date(m.Created) >= new Date(after.getTime() - 1000))
      .sort((a, b) => b.Created.localeCompare(a.Created));
    if (fresh[0]) {
      const msg = (await (
        await fetch(`${MAILPIT_URL}/api/v1/message/${fresh[0].ID}`)
      ).json()) as { Text: string };
      const code = msg.Text.match(/\b(\d{6})\b/)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`No sign-in code arrived for ${email}`);
}
