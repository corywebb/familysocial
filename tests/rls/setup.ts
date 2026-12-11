import { config } from "dotenv";

// RLS suites run against local Supabase. Values come from .env.local locally
// and from `supabase status` in CI.
config({ path: ".env.local", quiet: true });

for (const name of [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
]) {
  if (!process.env[name]) {
    throw new Error(
      `${name} is not set. Run \`supabase start\` and fill .env.local (see .env.example).`,
    );
  }
}
