import { NextResponse } from "next/server";
import { z } from "zod";
import { sendViaWaPulse } from "@/lib/bridge";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { appendAgentMessage, getConversation, setMessageDeliveryStatus } from "@/lib/store";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";

const schema = z.object({ text: z.string().min(1).max(4000) });

/**
 * POST balasan agen: catat sebagai "mengirim", kirim ke WhatsApp prospek
 * (soket sendiri, fallback jembatan WaPulse), lalu tandai "terkirim" atau
 * "gagal" (bisa dikirim ulang dari UI). Urutan ini membuat statusnya jujur.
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

  const sending = await appendAgentMessage(id, parsed.data.text, "agent", "mengirim");
  const messageId = sending?.messages[sending.messages.length - 1]?.id;

  let delivered = false;
  try {
    await sendWhatsAppText(conv.phone, parsed.data.text);
    delivered = true;
  } catch {
    delivered = await sendViaWaPulse(conv.phone, parsed.data.text);
  }
  if (messageId) {
    await setMessageDeliveryStatus(messageId, delivered ? "terkirim" : "gagal");
  }
  const updated = await getConversation(id);
  if (!delivered) {
    return NextResponse.json(
      { ok: false, delivered: false, error: "Gagal mengirim ke WhatsApp — pesan ditandai gagal dan bisa dikirim ulang", conversation: updated },
      { status: 502 },
    );
  }
  return NextResponse.json({ ok: true, delivered, conversation: updated });
}
