import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { exchangeGoogleCode, fetchGoogleProfile } from "@/lib/auth/google";
import { OAUTH_STATE_COOKIE, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/guard";
import { acceptGoogleProfile, issueSession } from "@/lib/auth/service";
import { logEvent } from "@/lib/logging";

/** GET /auth/callback — validasi state, tukar code, terbitkan sesi. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expected = (await cookies()).get(OAUTH_STATE_COOKIE)?.value;

  const fail = (message: string) => {
    const r = NextResponse.redirect(new URL("/login?error=" + encodeURIComponent(message), req.url));
    r.cookies.set(OAUTH_STATE_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
    return r;
  };

  if (!code || !state || !expected || state !== expected) {
    logEvent("warn", "auth.google.callback_failed", { outcome: "state-mismatch" });
    return fail("Sesi login tidak valid. Silakan coba lagi.");
  }

  try {
    const { accessToken } = await exchangeGoogleCode(code);
    const profile = await fetchGoogleProfile(accessToken);
    const user = await acceptGoogleProfile(profile);
    const { token, expiresAt } = await issueSession(user);

    const res = NextResponse.redirect(new URL("/", req.url));
    res.cookies.set(OAUTH_STATE_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
    res.cookies.set(
      SESSION_COOKIE,
      token,
      sessionCookieOptions(Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000))),
    );
    return res;
  } catch (e) {
    logEvent("error", "auth.google.callback_failed", {
      outcome: e instanceof Error ? e.message.slice(0, 80) : "unknown",
    });
    return fail("Login Google gagal. Silakan coba lagi.");
  }
}
