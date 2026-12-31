import { getConversation, setPendingAiDraft } from "./store";

/**
 * Agen AI CakraInbox: menyusun draf balasan dari OnPrem AI (dokumen
 * bersitasi). Draf TIDAK pernah dikirim langsung — ia menunggu persetujuan
 * manusia di inbox (status ai-review) dan baru terkirim setelah agen
 * menekan Setujui & Kirim.
 */
export interface AiAskResult {
  answer: string;
  citations: Array<{ source?: string }>;
  confidence: number;
  refused: boolean;
}

const ONPREM_BASE = () =>
  (process.env.ONPREM_API_URL || "http://127.0.0.1:8788").replace(/\/$/, "");

let cachedToken: { value: string; expiresAt: number } | null = null;

async function onpremToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) return cachedToken.value;
  // Tanpa default: kredensial agen OnPrem wajib dari env (fail-closed).
  // Password lama yang pernah ter-commit dianggap bocor dan harus dirotasi di OnPrem.
  const email = process.env.ONPREM_AGENT_EMAIL;
  const password = process.env.ONPREM_AGENT_PASSWORD;
  if (!email || !password) {
    throw new Error("ONPREM_AGENT_EMAIL/ONPREM_AGENT_PASSWORD belum diatur di env");
  }
  const res = await fetch(ONPREM_BASE() + "/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`OnPrem login HTTP ${res.status}`);
  const j = (await res.json()) as { token?: string };
  if (!j.token) throw new Error("OnPrem login tidak mengembalikan token");
  cachedToken = { value: j.token, expiresAt: Date.now() + 50 * 60_000 };
  return j.token;
}

/** Tanya OnPrem (mode ekstraktif bersitasi). */
export async function askOnprem(question: string): Promise<AiAskResult> {
  const token = await onpremToken();
  const res = await fetch(ONPREM_BASE() + "/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ pertanyaan: question }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`OnPrem /ask HTTP ${res.status}`);
  const j = (await res.json()) as {
    jawaban?: string;
    sitasi?: Array<{ sumber?: string }>;
    skor_teratas?: number;
    ditolak?: boolean;
    alasan?: string;
  };
  return {
    answer: String(j.jawaban ?? "").trim(),
    citations: Array.isArray(j.sitasi)
      ? j.sitasi.map((s) => ({ source: s.sumber }))
      : [],
    confidence: Number(j.skor_teratas ?? 0),
    refused: Boolean(j.ditolak) || /tidak ditemukan|tidak tersedia/i.test(String(j.alasan ?? "")),
  };
}

export interface AiDraftOutcome {
  drafted: boolean;
  reason: string;
  answer?: string;
}

const POLA_HANDOVER =
  /\b(komplain|keluhan|refund|retur barang|bayar sekarang|pembayaran|transfer|bicara dengan (petugas|orang|admin)|minta (petugas|orang)|operator|manusia|daftar (sekarang|langsung)|siap (daftar|jadi agen)|tawar|nego|diskon besar)\b/i;

/** Kasus yang wajib diserahkan ke petugas — tidak boleh dibalas otomatis. */
export function perluHandover(customerText: string, intent?: string): boolean {
  return intent === "siap_mitra" || POLA_HANDOVER.test(customerText);
}

/**
 * Susun draf balasan untuk satu pesan pelanggan dan simpan sebagai
 * pendingAiDraft (status ai-review). Mode percakapan "mati" tidak membuat
 * draf sama sekali. Pengiriman otomatis (mode "otomatis", bukan handover)
 * dilakukan pemanggil (whatsapp.ts) — fungsi ini sendiri tidak mengirim.
 */
export async function draftAiReplyForMessage(
  conversationId: string,
  customerText: string,
): Promise<AiDraftOutcome> {
  const conv = await getConversation(conversationId);
  if (!conv) return { drafted: false, reason: "conversation-not-found" };
  if (conv.aiMode === "mati") return { drafted: false, reason: "ai-mode-off" };

  const context =
    `Konteks percakapan (PT Cakra Guna Karya Nusa): sumber=${conv.source}, kota=${conv.city || "-"}, ` +
    `kategori=${conv.category}. Pertanyaan pelanggan: ${customerText}`;

  let result: AiAskResult;
  try {
    result = await askOnprem(context);
  } catch (e) {
    console.warn("[ai-agent] OnPrem tidak terjangkau:", e instanceof Error ? e.message : e);
    return { drafted: false, reason: "onprem-unavailable" };
  }

  const confident = result.citations.length > 0 && result.confidence >= 0.05 && !result.refused;
  if (!confident || !result.answer) {
    console.log(`[ai-agent] tanpa draf, serahkan ke manusia (${conversationId}): skor=${result.confidence}`);
    return { drafted: false, reason: "not-confident" };
  }

  await setPendingAiDraft(conversationId, {
    text: result.answer,
    citations: result.citations.length,
    confidence: result.confidence,
    createdAt: new Date().toISOString(),
  });
  console.log(
    `[ai-agent] draf menunggu persetujuan (${conversationId}, ${result.citations.length} sitasi, skor=${result.confidence})`,
  );
  return { drafted: true, reason: "drafted", answer: result.answer };
}
