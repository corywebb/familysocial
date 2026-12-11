import "server-only";

import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

import { publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Per-request Supabase client carrying the signed-in user's session.
 * Every user-facing read and write goes through this so RLS applies.
 * With Cache Components on, call it inside a <Suspense> boundary (it reads cookies).
 */
export async function createClient() {
  const cookieStore = await cookies();
  // Supabase reads the clock (token expiry) and callers may too (new Date()).
  // With Partial Prefetching, cookies() can resolve during prerendering, so mark
  // everything after this point as request-time. See next/dist/docs io.md.
  await io();

  return createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component, where cookies are read-only.
            // The proxy refreshes the session, so this is safe to ignore.
          }
        },
      },
    },
  );
}
