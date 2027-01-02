import { NextResponse } from "next/server";
import { isApiUser, requireRole } from "@/lib/auth/guard";
import { PERAN_BOLEH_SETUJUI_DRAF } from "@/lib/auth/roles";
import { sendViaWaPulse } from "@/lib/bridge";
import { sendWhatsAppText } from "@/lib/whatsapp";
import {
  appendAgentMessage,
  clearPendingAiDraft,
  getConversation,
  setMessageDeliveryStatus,
} from "@/lib/store";

/**
 * POST persetujuan draf AI: satu-satunya jalur draf terkirim ke WhatsApp.
 * Body opsional { text } untuk mengedit draf sebelum kirim. Status pesan:
 * mengirim -> terkirim (draf dibersihkan) / gagal (draf tetap menunggu).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(PERAN_BOLEH_SETUJUI_DRAF);
  if (!isApiUser(auth)) return auth;

  const { id } = await params;
  const conv = await getConversation(id);
  if (!conv?.pendingAiDraft) {
    return NextResponse.json({ ok: false, error: "Tidak ada draf AI yang menunggu persetujuan" }, { status: 404 });
  }

  const body = (await req.json().catch(() => null)) as { text?: string } | null;
  const text = (typeof body?.text === "string" && body.text.trim()) || conv.pendingAiDraft.text;

  const sending = await appendAgentMessage(id, text, "ai", "mengirim");
  const messageId = sending?.messages[sending.messages.length - 1]?.id;

  let delivered = false;
  try {
    await sendWhatsAppText(conv.phone, text);
    delivered = true;
  } catch {
    delivered = await sendViaWaPulse(conv.phone, text);
  }
  if (messageId) {
    await setMessageDeliveryStatus(messageId, delivered ? "terkirim" : "gagal");
  }
  if (!delivered) {
    const updated = await getConversation(id);
    return NextResponse.json(
      { ok: false, error: "Gagal mengirim ke WhatsApp — draf tetap tersimpan untuk dicoba lagi", conversation: updated },
      { status: 502 },
    );
  }

  await clearPendingAiDraft(id);
  const updated = await getConversation(id);
  return NextResponse.json({ ok: true, delivered: true, conversation: updated });
}
