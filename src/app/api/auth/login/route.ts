import { NextResponse } from "next/server";
import { z } from "zod";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/guard";
import { issueSession, loginWithPassword } from "@/lib/auth/service";
import { apiRateLimit } from "@/lib/security/rate-limit";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

/** POST /api/auth/login — login lokal (email+password), sesi HttpOnly. */
export async function POST(req: Request) {
  const limited = apiRateLimit(req, "locallogin", 5, 60_000);
  if (limited) return limited;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Email atau password tidak valid" }, { status: 400 });
  }

  const user = await loginWithPassword(parsed.data.email, parsed.data.password);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Email atau password salah" }, { status: 401 });
  }

  const { token, expiresAt } = await issueSession(user);
  const res = NextResponse.json({ ok: true, user: { email: user.email, name: user.name, role: user.role } });
  res.cookies.set(
    SESSION_COOKIE,
    token,
    sessionCookieOptions(Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000))),
  );
  return res;
}
