import type { EmailOtpType } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { NEXT_COOKIE, postSignInPath } from "@/features/auth/session";
import { safeNextPath } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

const EMAIL_TYPES = new Set<EmailOtpType>(["email", "magiclink", "signup"]);

/** The "Sign in" button in the sign-in email lands here. */
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailOtpType | null;
  const cookieStore = await cookies();
  const next = safeNextPath(cookieStore.get(NEXT_COOKIE)?.value);

  if (tokenHash && type && EMAIL_TYPES.has(type)) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error && data.user) {
      cookieStore.delete(NEXT_COOKIE);
      const dest = await postSignInPath(supabase, data.user.id, next);
      return NextResponse.redirect(new URL(dest, request.nextUrl.origin));
    }
  }

  return NextResponse.redirect(
    new URL("/sign-in?error=link", request.nextUrl.origin),
  );
}
