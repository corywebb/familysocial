import { publicEnvSchema } from "./env-schema";

// Public values, safe in the browser bundle. Next.js inlines NEXT_PUBLIC_* at
// build time only when they are referenced literally, so list them one by one.
export const publicEnv = publicEnvSchema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
});
