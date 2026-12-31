import { NextResponse } from "next/server";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";
import { listAutomationRules, listConversations } from "@/lib/store";

// Selalu dinamis: data percakapan berubah dari soket/webhook async.
export const dynamic = "force-dynamic";

/** GET daftar percakapan prospek — khusus sesi login aktif. */
export async function GET() {
  const user = await requireApiUser();
  if (!isApiUser(user)) return user;
  const conversations = await listConversations();
  return NextResponse.json({ conversations, total: conversations.length, automationRules: await listAutomationRules() });
}
