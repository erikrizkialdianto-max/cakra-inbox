import { NextResponse } from "next/server";
import { verify } from "@/lib/bridge";
import { ingestEvent } from "@/lib/store";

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
  if (!externalId || !phone || !text) {
    return NextResponse.json({ ok: false, error: "externalId/phone/text wajib diisi" }, { status: 400 });
  }
  const conv = await ingestEvent({
    externalId,
    phone,
    senderName: String(body.senderName ?? ""),
    text,
    timestamp: String(body.timestamp ?? new Date().toISOString()),
    fromMe: Boolean(body.fromMe),
  });
  return NextResponse.json({ ok: true, conversationId: conv?.id ?? null });
}
