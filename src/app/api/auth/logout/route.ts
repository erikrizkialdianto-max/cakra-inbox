import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/guard";
import { revokeSession } from "@/lib/auth/service";

/** POST /api/auth/logout — cabut sesi server dan bersihkan cookie. */
export async function POST() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  await revokeSession(token).catch(() => null);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
