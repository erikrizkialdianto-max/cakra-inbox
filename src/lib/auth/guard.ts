import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verifySessionToken, type SessionUser } from "./service";

export const SESSION_COOKIE = "cakra_session";
export const OAUTH_STATE_COOKIE = "cakra_oauth_state";

export function sessionCookieOptions(maxAgeSec: number) {
  const secure = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSec,
  };
}

/** User dari cookie sesi, atau null. Dipakai route handler dan layout server. */
export async function currentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token).catch(() => null);
}

/** API: 401 JSON bila belum login (tidak bocor stack/query). */
export async function requireApiUser(): Promise<SessionUser | NextResponse> {
  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  return user;
}

export function isApiUser(v: SessionUser | NextResponse): v is SessionUser {
  return !(v instanceof NextResponse);
}

/** API: 401 belum login, 403 bila role tidak diizinkan (matriks Fase 1). */
export async function requireRole(
  roles: SessionUser["role"][],
): Promise<SessionUser | NextResponse> {
  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!roles.includes(user.role)) {
    return NextResponse.json({ ok: false, error: "Tidak diizinkan untuk role ini" }, { status: 403 });
  }
  return user;
}

export { bolehPeran } from "./roles";
