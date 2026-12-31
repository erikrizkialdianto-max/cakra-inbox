import { NextResponse } from "next/server";
import { ensureWaStarted, getWaStatus } from "@/lib/whatsapp";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";

/** GET status soket WhatsApp CakraInbox (+ QR pairing bila scanning). Khusus sesi login. */
export async function GET() {
  const user = await requireApiUser();
  if (!isApiUser(user)) return user;
  await ensureWaStarted().catch(() => null);
  return NextResponse.json(getWaStatus());
}

/** POST mulai soket secara eksplisit (dari tombol di halaman Setting). Khusus sesi login. */
export async function POST() {
  const user = await requireApiUser();
  if (!isApiUser(user)) return user;
  await ensureWaStarted().catch(() => null);
  return NextResponse.json(getWaStatus());
}
