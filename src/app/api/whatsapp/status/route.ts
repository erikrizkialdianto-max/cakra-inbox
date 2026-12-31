import { NextResponse } from "next/server";
import { ensureWaStarted, getWaStatus } from "@/lib/whatsapp";

/** GET status soket WhatsApp CakraInbox (+ QR pairing bila scanning). */
export async function GET() {
  void ensureWaStarted();
  return NextResponse.json(getWaStatus());
}
