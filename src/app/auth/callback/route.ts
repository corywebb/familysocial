import { NextResponse, type NextRequest } from "next/server";

import { postSignInPath } from "@/features/auth/session";
import { safeNextPath } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

/** OAuth (Google, Apple) returns here with a PKCE code. Providers are enabled later. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      const dest = await postSignInPath(supabase, data.user.id, next);
      return NextResponse.redirect(new URL(dest, request.nextUrl.origin));
    }
  }

  return NextResponse.redirect(
    new URL("/sign-in?error=link", request.nextUrl.origin),
  );
}
