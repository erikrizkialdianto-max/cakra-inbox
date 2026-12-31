import { NextResponse } from "next/server";
import { z } from "zod";
import { sendViaWaPulse } from "@/lib/bridge";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { appendAgentMessage, getConversation } from "@/lib/store";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";

const schema = z.object({ text: z.string().min(1).max(4000) });

/**
 * POST balasan agen: simpan ke percakapan lokal, lalu kirim ke WhatsApp
 * prospek — utama lewat soket CakraInbox sendiri; bila soketnya belum
 * terhubung, fallback lewat jembatan WaPulse (`POST /api/inbox/send`).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (!isApiUser(auth)) return auth;
  const { id } = await params;
  const conv = await getConversation(id);
  if (!conv) return NextResponse.json({ ok: false, error: "Percakapan tidak ditemukan" }, { status: 404 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "text wajib diisi" }, { status: 400 });
  }

  // Kirim DULU, baru catat: pesan gagal tidak pernah tampil seolah terkirim.
  let delivered = false;
  try {
    await sendWhatsAppText(conv.phone, parsed.data.text);
    delivered = true;
  } catch {
    delivered = await sendViaWaPulse(conv.phone, parsed.data.text);
  }
  if (!delivered) {
    return NextResponse.json(
      { ok: false, delivered: false, error: "Gagal mengirim ke WhatsApp — pesan tidak dicatat" },
      { status: 502 },
    );
  }
  const updated = await appendAgentMessage(id, parsed.data.text);
  return NextResponse.json({ ok: true, delivered, conversation: updated });
}
