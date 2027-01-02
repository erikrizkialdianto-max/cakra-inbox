import { NextResponse } from "next/server";
import { ensureWaStarted, getWaStatus } from "@/lib/whatsapp";
import { isApiUser, requireApiUser, requireRole } from "@/lib/auth/guard";
import { PERAN_BOLEH_PAIRING } from "@/lib/auth/roles";

/** GET status soket WhatsApp CakraInbox (+ QR pairing bila scanning). Khusus sesi login. Tidak memulai soket — mulai hanya lewat POST khusus Super Admin. */
export async function GET() {
  const user = await requireApiUser();
  if (!isApiUser(user)) return user;
  return NextResponse.json(getWaStatus());
}

/** POST mulai soket secara eksplisit (dari tombol di halaman Setting). Khusus Super Admin (pairing). */
export async function POST() {
  const user = await requireRole(PERAN_BOLEH_PAIRING);
  if (!isApiUser(user)) return user;
  await ensureWaStarted().catch(() => null);
  return NextResponse.json(getWaStatus());
}
