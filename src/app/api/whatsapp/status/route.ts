import { NextResponse } from "next/server";
import { ensureWaStarted, getWaStatus } from "@/lib/whatsapp";

/** GET status soket WhatsApp CakraInbox (+ QR pairing bila scanning). */
export async function GET() {
  await ensureWaStarted().catch(() => null);
  return NextResponse.json(getWaStatus());
}

/** POST mulai soket secara eksplisit (dari tombol di halaman Setting). */
export async function POST() {
  await ensureWaStarted().catch(() => null);
  return NextResponse.json(getWaStatus());
}
