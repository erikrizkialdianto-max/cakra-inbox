import { NextResponse } from "next/server";
import { verify } from "@/lib/bridge";
import { ingestEvent } from "@/lib/store";
import { MAKS_UKURAN_MEDIA, namaAman, simpanMedia, urlMedia } from "@/lib/media";

/**
 * POST /api/inbox/events — webhook dari WaPulse (HMAC INBOX_BRIDGE_SECRET).
 * Pesan personal diteruskan WaPulse ke sini; di-ingest idempoten per
 * externalId lalu diklasifikasi (Ref/kota/kategori) untuk percakapan baru.
 */
export async function POST(req: Request) {
  const raw = await req.text().catch(() => "");
  if (!verify(raw, req.headers.get("x-inbox-signature"))) {
    return NextResponse.json({ ok: false, error: "Signature tidak valid" }, { status: 401 });
  }
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false, error: "Body tidak valid" }, { status: 400 });
  }
  const externalId = String(body.externalId ?? "");
  const phone = String(body.phone ?? "").replace(/[^0-9]/g, "");
  const text = String(body.text ?? "").trim();
  if (!externalId || !phone) {
    return NextResponse.json({ ok: false, error: "externalId/phone wajib diisi" }, { status: 400 });
  }

  // Media lampiran dari jembatan WaPulse (base64, maks 10 MB di sisi terima).
  let media:
    | { mediaType: "image" | "document" | "audio"; mediaUrl: string; mediaName?: string }
    | undefined;
  const mediaRaw = body.media as { mediaType?: unknown; fileName?: unknown; base64?: unknown } | undefined;
  if (mediaRaw !== undefined) {
    const mediaType = String(mediaRaw.mediaType ?? "");
    const fileName = String(mediaRaw.fileName ?? "");
    const base64 = String(mediaRaw.base64 ?? "");
    if (!["image", "document", "audio"].includes(mediaType) || !fileName || !base64) {
      return NextResponse.json({ ok: false, error: "media tidak valid (mediaType/fileName/base64)" }, { status: 400 });
    }
    const buffer = Buffer.from(base64, "base64");
    if (buffer.length === 0 || buffer.length > MAKS_UKURAN_MEDIA) {
      return NextResponse.json({ ok: false, error: "media kosong atau melebihi 10 MB" }, { status: 413 });
    }
    const namaBerkas = `${externalId.replace(/[^\w\-]+/g, "_")}-${namaAman(fileName)}`;
    simpanMedia(phone, namaBerkas, buffer);
    media = {
      mediaType: mediaType as "image" | "document" | "audio",
      mediaUrl: urlMedia(phone, namaBerkas),
      mediaName: fileName,
    };
  }
  if (!text && !media) {
    return NextResponse.json({ ok: false, error: "text atau media wajib diisi" }, { status: 400 });
  }
  const labelMedia =
    media?.mediaType === "image" ? "[Gambar]" : media?.mediaType === "audio" ? "[Voice note]" : media ? "[Dokumen]" : "";
  const conv = await ingestEvent({
    externalId,
    phone,
    senderName: String(body.senderName ?? ""),
    text: text || labelMedia,
    timestamp: String(body.timestamp ?? new Date().toISOString()),
    fromMe: Boolean(body.fromMe),
    media,
  });
  return NextResponse.json({ ok: true, conversationId: conv?.id ?? null });
}
