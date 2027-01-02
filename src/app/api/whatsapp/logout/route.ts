import { NextResponse } from "next/server";
import { logoutWhatsApp } from "@/lib/whatsapp";
import { isApiUser, requireRole } from "@/lib/auth/guard";
import { PERAN_BOLEH_PAIRING } from "@/lib/auth/roles";

/** POST putuskan tautan WhatsApp CakraInbox (perangkat dicabut, QR baru menyusul). Khusus Super Admin. */
export async function POST() {
  const user = await requireRole(PERAN_BOLEH_PAIRING);
  if (!isApiUser(user)) return user;
  void logoutWhatsApp();
  return NextResponse.json({ ok: true });
}
