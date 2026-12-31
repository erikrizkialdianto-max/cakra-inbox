import { NextResponse } from "next/server";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";
import { sendViaWaPulse } from "@/lib/bridge";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { appendAgentMessage, clearPendingAiDraft, getConversation } from "@/lib/store";

/**
 * POST persetujuan draf AI: hanya dari sini draf dikirim ke WhatsApp.
 * Body opsional { text } untuk mengedit draf sebelum kirim.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (!isApiUser(auth)) return auth;

  const { id } = await params;
  const conv = await getConversation(id);
  if (!conv?.pendingAiDraft) {
    return NextResponse.json({ ok: false, error: "Tidak ada draf AI yang menunggu persetujuan" }, { status: 404 });
  }

  const body = (await req.json().catch(() => null)) as { text?: string } | null;
  const text = (typeof body?.text === "string" && body.text.trim()) || conv.pendingAiDraft.text;

  let delivered = false;
  try {
    await sendWhatsAppText(conv.phone, text);
    delivered = true;
  } catch {
    delivered = await sendViaWaPulse(conv.phone, text);
  }
  if (!delivered) {
    return NextResponse.json(
      { ok: false, error: "Gagal mengirim ke WhatsApp — draf tetap tersimpan untuk dicoba lagi" },
      { status: 502 },
    );
  }

  const updated = await appendAgentMessage(id, text, "ai");
  await clearPendingAiDraft(id);
  return NextResponse.json({ ok: true, delivered: true, conversation: updated });
}
