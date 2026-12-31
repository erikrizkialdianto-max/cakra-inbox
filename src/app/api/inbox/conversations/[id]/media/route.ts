import { NextResponse } from "next/server";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";
import { sendWhatsAppMedia } from "@/lib/whatsapp";
import { appendAgentMessage, getConversation, setMessageDeliveryStatus } from "@/lib/store";
import {
  MAKS_UKURAN_MEDIA,
  extDariNama,
  mimeDariExt,
  namaAman,
  simpanMedia,
  urlMedia,
} from "@/lib/media";

export const dynamic = "force-dynamic";

/**
 * POST kirim berkas ke prospek (multipart: file + caption opsional).
 * Batas 10 MB. Status pesan mengikuti pola teks: mengirim -> terkirim/gagal.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (!isApiUser(auth)) return auth;
  const { id } = await params;
  const conv = await getConversation(id);
  if (!conv) return NextResponse.json({ ok: false, error: "Percakapan tidak ditemukan" }, { status: 404 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "file wajib diisi" }, { status: 400 });
  }
  if (file.size > MAKS_UKURAN_MEDIA) {
    return NextResponse.json({ ok: false, error: `Berkas melebihi batas ${MAKS_UKURAN_MEDIA / 1024 / 1024} MB` }, { status: 413 });
  }
  const kind: "image" | "document" | "audio" = file.type.startsWith("image/")
    ? "image"
    : file.type.startsWith("audio/")
      ? "audio"
      : "document";
  const caption = String(form?.get("caption") || "").slice(0, 1000);
  const buffer = Buffer.from(await file.arrayBuffer());
  const namaBerkas = `${Date.now()}-${namaAman(file.name || "berkas")}`;
  simpanMedia(conv.phone, namaBerkas, buffer);
  const label =
    caption.trim() || (kind === "image" ? "[Gambar]" : kind === "audio" ? "[Voice note]" : `[Dokumen] ${file.name}`);

  const sending = await appendAgentMessage(id, label, "agent", "mengirim", {
    mediaType: kind,
    mediaUrl: urlMedia(conv.phone, namaBerkas),
    mediaName: file.name,
  });
  const messageId = sending?.messages[sending.messages.length - 1]?.id;

  let delivered = false;
  try {
    await sendWhatsAppMedia(conv.phone, buffer, kind, {
      fileName: file.name,
      mimetype: file.type || mimeDariExt(extDariNama(file.name)),
      caption: caption.trim() || undefined,
    });
    delivered = true;
  } catch {
    delivered = false;
  }
  if (messageId) await setMessageDeliveryStatus(messageId, delivered ? "terkirim" : "gagal");
  const updated = await getConversation(id);
  return NextResponse.json(
    { ok: delivered, delivered, conversation: updated, error: delivered ? undefined : "Gagal mengirim berkas — bisa dikirim ulang" },
    { status: delivered ? 200 : 502 },
  );
}
