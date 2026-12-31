import { NextResponse } from "next/server";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";
import { listActiveUsers } from "@/lib/repositories/users";

export const dynamic = "force-dynamic";

/** Daftar user aktif minimal untuk dropdown penugasan (wajib login). */
export async function GET() {
  const user = await requireApiUser();
  if (!isApiUser(user)) return user;
  const users = await listActiveUsers();
  return NextResponse.json({ users });
}
