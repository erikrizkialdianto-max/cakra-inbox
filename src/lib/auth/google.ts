import crypto from "node:crypto";
import { getEnv } from "@/lib/env";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";

/** State OAuth2 sekali pakai (cookie HttpOnly berumur 10 menit). */
export function newOAuthState(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function googleAuthUrl(state: string): string {
  const e = getEnv();
  const params = new URLSearchParams({
    client_id: e.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: e.GOOGLE_REDIRECT_URI ?? "",
    response_type: "code",
    scope: "openid email profile",
    state,
    access_type: "offline",
    prompt: "consent",
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export interface GoogleTokens {
  accessToken: string;
}

export async function exchangeGoogleCode(code: string): Promise<GoogleTokens> {
  const e = getEnv();
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: e.GOOGLE_CLIENT_ID ?? "",
      client_secret: e.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: e.GOOGLE_REDIRECT_URI ?? "",
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`Google token exchange HTTP ${res.status}`);
  const j = (await res.json()) as { access_token?: string };
  if (!j.access_token) throw new Error("Google tidak mengembalikan access_token");
  return { accessToken: j.access_token };
}

export async function fetchGoogleProfile(accessToken: string) {
  const res = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Google userinfo HTTP ${res.status}`);
  const j = (await res.json()) as { sub?: string; email?: string; name?: string };
  if (!j.sub || !j.email) throw new Error("Profil Google tidak lengkap");
  return { subject: j.sub, email: j.email, name: j.name || j.email };
}
