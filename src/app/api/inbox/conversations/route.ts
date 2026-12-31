import { NextResponse } from "next/server";
import { listConversations } from "@/lib/store";

// Selalu dinamis: data percakapan berubah dari soket/webhook async.
export const dynamic = "force-dynamic";

/** GET daftar percakapan prospek (store in-memory gateway). */
export async function GET() {
  const conversations = listConversations();
  return NextResponse.json({ conversations, total: conversations.length });
}
