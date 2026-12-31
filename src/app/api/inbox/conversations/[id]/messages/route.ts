import { NextResponse } from "next/server";
import { z } from "zod";
import { sendViaWaPulse } from "@/lib/bridge";
import { appendAgentMessage, getConversation } from "@/lib/store";

const schema = z.object({ text: z.string().min(1).max(4000) });

/**
 * POST balasan agen: simpan ke percakapan lokal, lalu teruskan ke WhatsApp
 * prospek lewat WaPulse (`POST /api/inbox/send`, HMAC).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const conv = getConversation(id);
  if (!conv) return NextResponse.json({ ok: false, error: "Percakapan tidak ditemukan" }, { status: 404 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "text wajib diisi" }, { status: 400 });
  }

  const updated = appendAgentMessage(id, parsed.data.text);
  const delivered = await sendViaWaPulse(conv.phone, parsed.data.text);
  return NextResponse.json({ ok: true, delivered, conversation: updated });
}
