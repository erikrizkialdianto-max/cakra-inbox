import { NextResponse } from "next/server";
import { logoutWhatsApp } from "@/lib/whatsapp";

/** POST putuskan tautan WhatsApp CakraInbox (perangkat dicabut, QR baru menyusul). */
export async function POST() {
  void logoutWhatsApp();
  return NextResponse.json({ ok: true });
}
