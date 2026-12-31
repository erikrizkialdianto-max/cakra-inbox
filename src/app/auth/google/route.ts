import { NextResponse } from "next/server";
import { googleAuthUrl, newOAuthState } from "@/lib/auth/google";
import { OAUTH_STATE_COOKIE, sessionCookieOptions } from "@/lib/auth/guard";
import { googleConfigured } from "@/lib/env";
import { apiRateLimit } from "@/lib/security/rate-limit";

/** GET /auth/google — mulai login Google (state acak di cookie HttpOnly). */
export async function GET(req: Request) {
  if (!googleConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Login Google belum dikonfigurasi (GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI/SUPER_ADMIN_EMAIL)." },
      { status: 503 },
    );
  }
  const limited = apiRateLimit(req, "googlesignin", 20, 60_000);
  if (limited) return limited;

  const state = newOAuthState();
  const res = NextResponse.redirect(googleAuthUrl(state));
  res.cookies.set(OAUTH_STATE_COOKIE, state, sessionCookieOptions(600));
  return res;
}
