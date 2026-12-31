import fs from "node:fs";
import path from "node:path";
import type { Conversation } from "./types";
import { classifyIncoming } from "./classify";

/**
 * Store percakapan berbasis berkas JSON (MVP gateway). Webhook, daftar,
 * dan kirim balasan berjalan sebagai modul terpisah di bundle Next.js —
 * state memori per-route tidak terbagi, jadi berkas adalah sumber
 * kebenaran tunggalnya. Path dikunci dari env CAKRA_INBOX_DATA_DIR bila
 * ada, selain itu <akar proyek>/data (cwd proses tidak bisa dipercaya).
 */
const DATA_DIR =
  process.env.CAKRA_INBOX_DATA_DIR || "C:/Users/EliteBook/cakra-inbox/data";
const DATA_FILE = path.join(DATA_DIR, "conversations.json");

interface StoreShape {
  seq: number;
  seen: string[];
  conversations: Conversation[];
}

const emptyStore = (): StoreShape => ({ seq: 0, seen: [], conversations: [] });

function load(): StoreShape {
  // Selalu baca segar dari disk — cache modul bisa basi antar-route.
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) as StoreShape;
  } catch {
    return emptyStore();
  }
}

function save(store: StoreShape): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = DATA_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(store), "utf8");
    fs.renameSync(tmp, DATA_FILE);
  } catch (e) {
    console.warn("[cakra-inbox] gagal menyimpan store:", e instanceof Error ? e.message : e);
  }
}

export interface IncomingEvent {
  externalId: string;
  phone: string;
  senderName: string;
  text: string;
  timestamp: string;
  fromMe: boolean;
}

const fmtTime = (iso: string): string =>
  new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

export function ingestEvent(evt: IncomingEvent): Conversation | null {
  const store = load();
  if (store.seen.includes(evt.externalId)) return null;
  store.seen.push(evt.externalId);

  const time = fmtTime(evt.timestamp);
  const existing = store.conversations.find((c) => c.phone === evt.phone);
  if (existing) {
    // Dedup echo soket: balasan agen yang sama (teks persis, menit yang
    // sama, sudah dicatat appendAgentMessage) tidak ditambahkan dua kali.
    if (
      evt.fromMe &&
      existing.messages.some((m) => m.role === "agent" && m.text === evt.text && m.time === time)
    ) {
      save(store);
      return existing;
    }
    existing.messages.push({
      id: evt.externalId,
      role: evt.fromMe ? "agent" : "customer",
      text: evt.text,
      time,
    });
    existing.lastAt = time;
    if (!evt.fromMe) existing.unread += 1;
    // Nama kontak asli dari pushName/pesan: jangan biarkan nama nomor mentah.
    const realName = evt.senderName?.trim();
    if (!evt.fromMe && realName && existing.customer === existing.phone) {
      existing.customer = realName;
    }
    save(store);
    return existing;
  }

  // Pesan balasan kita sendiri (fromMe) tidak pernah membuka percakapan
  // baru — tanpa pesan masuk sebelumnya, ia tidak punya lawan bicara.
  if (evt.fromMe) {
    save(store);
    return null;
  }

  const classified = classifyIncoming(evt.text);
  const conv: Conversation = {
    id: `c${++store.seq}`,
    customer: evt.senderName?.trim() || evt.phone,
    phone: evt.phone,
    city: classified.city,
    source: classified.source,
    category: classified.category,
    status: evt.fromMe ? "human" : "new",
    intent: classified.intent,
    assignee: "Belum ditugaskan",
    labels: classified.labels,
    unread: evt.fromMe ? 0 : 1,
    lastAt: time,
    messages: [
      { id: evt.externalId, role: evt.fromMe ? "agent" : "customer", text: evt.text, time },
    ],
  };
  store.conversations.push(conv);
  save(store);
  console.log(`[cakra-inbox] prospek baru ${conv.phone} (${conv.source}/${conv.category})`);
  return conv;
}

export function listConversations(): Conversation[] {
  return [...load().conversations].reverse();
}

export function getConversation(id: string): Conversation | null {
  return load().conversations.find((c) => c.id === id) ?? null;
}

/** Simpan draf AI yang menunggu persetujuan (tidak dikirim ke WhatsApp). */
export function setPendingAiDraft(
  id: string,
  draft: { text: string; citations: number; confidence: number; createdAt: string },
): Conversation | null {
  const store = load();
  const conv = store.conversations.find((c) => c.id === id);
  if (!conv) return null;
  conv.pendingAiDraft = draft;
  conv.status = "ai-review";
  save(store);
  return conv;
}

/** Hapus draf pending (setelah dikirim atau ditolak). */
export function clearPendingAiDraft(id: string): void {
  const store = load();
  const conv = store.conversations.find((c) => c.id === id);
  if (!conv?.pendingAiDraft) return;
  delete conv.pendingAiDraft;
  if (conv.status === "ai-review") conv.status = "human";
  save(store);
}

export function appendAgentMessage(id: string, text: string, role: "agent" | "ai" = "agent"): Conversation | null {
  const store = load();
  const conv = store.conversations.find((c) => c.id === id);
  if (!conv) return null;
  conv.messages.push({
    id: `local-${Date.now()}`,
    role,
    text,
    time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
  });
  conv.status = "human";
  conv.unread = 0;
  conv.lastAt = conv.messages[conv.messages.length - 1].time;
  save(store);
  return conv;
}
