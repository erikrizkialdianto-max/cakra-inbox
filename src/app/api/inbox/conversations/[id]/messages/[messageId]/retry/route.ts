import { NextResponse } from "next/server";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";
import fs from "node:fs";
import { sendViaWaPulse } from "@/lib/bridge";
import { sendWhatsAppMedia, sendWhatsAppText } from "@/lib/whatsapp";
import { getConversation, setMessageDeliveryStatus } from "@/lib/store";
import { extDariNama, mimeDariExt, pathMedia } from "@/lib/media";

export const dynamic = "force-dynamic";

/**
 * POST kirim ulang satu pesan keluar yang gagal/tertunda.
 * Hanya untuk pesan agent/ai dengan status gagal (atau mengirim yang
 * prosesnya terputus) — pesan pelanggan tidak pernah dikirim ulang.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string; messageId: string }> },
) {
  const auth = await requireApiUser();
  if (!isApiUser(auth)) return auth;
  const { id, messageId } = await params;
  const conv = await getConversation(id);
  if (!conv) return NextResponse.json({ ok: false, error: "Percakapan tidak ditemukan" }, { status: 404 });

  const message = conv.messages.find((m) => m.id === messageId);
  if (!message || (message.role !== "agent" && message.role !== "ai")) {
    return NextResponse.json({ ok: false, error: "Pesan tidak ditemukan atau bukan pesan keluar" }, { status: 404 });
  }
  if (message.deliveryStatus !== "gagal" && message.deliveryStatus !== "mengirim") {
    return NextResponse.json({ ok: false, error: "Pesan ini tidak dalam keadaan gagal" }, { status: 409 });
  }

  await setMessageDeliveryStatus(messageId, "mengirim");
  let delivered = false;
  if (message.mediaUrl && message.mediaType) {
    // Kirim ulang berkas dari simpanan lokal.
    const segmen = message.mediaUrl.split("/").map(decodeURIComponent);
    const berkas = segmen[segmen.length - 1];
    const target = berkas ? pathMedia(conv.phone, berkas) : null;
    if (target && fs.existsSync(target)) {
      try {
        await sendWhatsAppMedia(conv.phone, fs.readFileSync(target), message.mediaType, {
          fileName: message.mediaName || berkas,
          mimetype: mimeDariExt(extDariNama(berkas || "")),
          caption: message.text.startsWith("[") ? undefined : message.text,
        });
        delivered = true;
      } catch {
        delivered = false;
      }
    }
  } else {
    try {
      await sendWhatsAppText(conv.phone, message.text);
      delivered = true;
    } catch {
      delivered = await sendViaWaPulse(conv.phone, message.text);
    }
  }
  await setMessageDeliveryStatus(messageId, delivered ? "terkirim" : "gagal");
  const updated = await getConversation(id);
  return NextResponse.json(
    { ok: delivered, delivered, conversation: updated, error: delivered ? undefined : "Masih gagal mengirim — coba lagi nanti" },
    { status: delivered ? 200 : 502 },
  );
}
