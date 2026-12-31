import { NextResponse } from "next/server";
import { listConversations } from "@/lib/store";

/** GET daftar percakapan prospek (store in-memory gateway). */
export async function GET() {
  const conversations = listConversations();
  return NextResponse.json({ conversations, total: conversations.length });
}
