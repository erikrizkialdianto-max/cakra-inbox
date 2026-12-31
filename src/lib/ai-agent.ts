import { appendAgentMessage, getConversation } from "./store";

/**
 * Agen AI CakraInbox: menjawab prospek dari OnPrem AI (dokumen bersitasi).
 * Hanya jawaban dengan sitasi yang dikirim otomatis; selebihnya diserahkan
 * ke agen manusia (status percakapan berubah, tanpa pesan keluar).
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
  const email = process.env.ONPREM_AGENT_EMAIL || "admin@onprem.local";
  const password = process.env.ONPREM_AGENT_PASSWORD || "AdminRahasia2026!";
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

export interface AiReplyOutcome {
  replied: boolean;
  reason: string;
  answer?: string;
}

/**
 * Jalankan agen untuk satu pesan pelanggan: bangun pertanyaan dengan
 * konteks (sumber/kota/kategori), tanya OnPrem, lalu:
 * - punya sitasi & yakin  → kirim via WhatsApp (callback pengirim)
 * - selain itu             → serahkan ke manusia (tanpa pesan keluar)
 */
export async function runAiAgentForMessage(
  conversationId: string,
  customerText: string,
  send: (phone: string, text: string) => Promise<boolean>,
): Promise<AiReplyOutcome> {
  const conv = getConversation(conversationId);
  if (!conv) return { replied: false, reason: "conversation-not-found" };

  const context =
    `Konteks percakapan (PT Cakra Guna Karya Nusa): sumber=${conv.source}, kota=${conv.city || "-"}, ` +
    `kategori=${conv.category}. Pertanyaan pelanggan: ${customerText}`;

  let result: AiAskResult;
  try {
    result = await askOnprem(context);
  } catch (e) {
    console.warn("[ai-agent] OnPrem tidak terjangkau:", e instanceof Error ? e.message : e);
    return { replied: false, reason: "onprem-unavailable" };
  }

  const confident = result.citations.length > 0 && result.confidence >= 0.05 && !result.refused;
  if (!confident || !result.answer) {
    console.log(`[ai-agent] diserahkan ke manusia (${conversationId}): skor=${result.confidence}`);
    return { replied: false, reason: "not-confident" };
  }

  const delivered = await send(conv.phone, result.answer);
  if (!delivered) return { replied: false, reason: "send-failed", answer: result.answer };

  appendAgentMessage(conversationId, result.answer);
  // appendAgentMessage menandai role agent; koreksi penanda AI di store:
  const stored = getConversation(conversationId);
  const last = stored?.messages[stored.messages.length - 1];
  if (last) last.role = "ai";
  console.log(`[ai-agent] balasan AI terkirim ke ${conv.phone} (${result.citations.length} sitasi)`);
  return { replied: true, reason: "answered", answer: result.answer };
}
