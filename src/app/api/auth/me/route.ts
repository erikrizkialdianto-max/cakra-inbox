import { NextResponse } from "next/server";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

/** User yang sedang login (untuk filter "Chat saya" dan penugasan). */
export async function GET() {
  const user = await requireApiUser();
  if (!isApiUser(user)) return user;
  return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
}
