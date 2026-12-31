import { NextResponse } from "next/server";
import { logoutWhatsApp } from "@/lib/whatsapp";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";

/** POST putuskan tautan WhatsApp CakraInbox (perangkat dicabut, QR baru menyusul). Khusus sesi login. */
export async function POST() {
  const user = await requireApiUser();
  if (!isApiUser(user)) return user;
  void logoutWhatsApp();
  return NextResponse.json({ ok: true });
}
