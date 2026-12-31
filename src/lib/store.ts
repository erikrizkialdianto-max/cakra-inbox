import fs from "node:fs";
import path from "node:path";
import type { AutomationRule, Conversation, ConvStatus } from "./types";
import { classifyIncoming } from "./classify";
import { AUTOMATION_RULES } from "./data";

/**
 * Store percakapan berbasis berkas JSON (MVP gateway). Webhook, daftar,
 * dan kirim balasan berjalan sebagai modul terpisah di bundle Next.js —
 * state memori per-route tidak terbagi, jadi berkas adalah sumber
 * kebenaran tunggalnya. Lokasi data dari CAKRA_INBOX_DATA_DIR (wajib di
 * server), default <cwd>/data proyek — tanpa path absolut mesin tertentu.
 */
const DATA_DIR = process.env.CAKRA_INBOX_DATA_DIR || path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "conversations.json");

interface StoreShape {
  seq: number;
  seen: string[];
  conversations: Conversation[];
  automationRules?: AutomationRule[];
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
  // Gagal simpan harus terlihat sebagai error, bukan diam-diam hilang.
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(store), "utf8");
  fs.renameSync(tmp, DATA_FILE);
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
    // Dedup echo soket: balasan kita yang sama (teks persis, menit yang
    // sama, sudah dicatat sebagai agent ATAU ai saat persetujuan/draf)
    // tidak ditambahkan dua kali.
    if (
      evt.fromMe &&
      existing.messages.some(
        (m) => (m.role === "agent" || m.role === "ai") && m.text === evt.text && m.time === time,
      )
    ) {
      save(store);
      return existing;
    }
    existing.messages.push({
      id: evt.externalId,
      role: evt.fromMe ? "agent" : "customer",
      text: evt.text,
      time,
      at: evt.timestamp,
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
      { id: evt.externalId, role: evt.fromMe ? "agent" : "customer", text: evt.text, time, at: evt.timestamp },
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
  const now = new Date();
  const time = now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  // Echo soket (fromMe) bisa tiba lebih dulu saat pengiriman berjalan:
  // bila teks yang sama sudah tercatat di menit ini, cukup naikkan
  // labelnya (agent -> ai) — jangan dobel.
  const echo = [...conv.messages].reverse().find(
    (m) => (m.role === "agent" || m.role === "ai") && m.text === text && m.time === time,
  );
  if (echo) {
    echo.role = role;
    echo.at = echo.at ?? now.toISOString();
  } else {
    conv.messages.push({ id: `local-${Date.now()}`, role, text, time, at: now.toISOString() });
  }
  // Label AI tersimpan eksplisit lewat save() di bawah (bukan mutasi diam-diam).
  conv.status = role === "ai" ? "ai" : "human";
  conv.unread = 0;
  conv.lastAt = conv.messages[conv.messages.length - 1].time;
  save(store);
  return conv;
}

export interface ConversationPatch {
  status?: ConvStatus;
  assignee?: string;
  labels?: string[];
  csat?: 1 | 2 | 3 | 4 | 5;
  unread?: number;
}

/** Patch status/penugasan/label/CSAT yang tersimpan di server (anti tertimpa polling). */
export function updateConversation(id: string, patch: ConversationPatch): Conversation | null {
  const store = load();
  const conv = store.conversations.find((c) => c.id === id);
  if (!conv) return null;
  if (patch.status) conv.status = patch.status;
  if (patch.assignee !== undefined) conv.assignee = patch.assignee;
  if (patch.labels) conv.labels = [...new Set(patch.labels)];
  if (patch.csat) conv.csat = patch.csat;
  if (patch.unread !== undefined) conv.unread = patch.unread;
  save(store);
  return conv;
}

/** Aturan automasi tersimpan di server; seed dari daftar default bila belum ada. */
export function listAutomationRules(): AutomationRule[] {
  return load().automationRules ?? AUTOMATION_RULES;
}

export function setAutomationRuleEnabled(id: string, enabled: boolean): AutomationRule[] {
  const store = load();
  const rules = (store.automationRules ?? AUTOMATION_RULES).map((r) =>
    r.id === id ? { ...r, enabled } : r,
  );
  store.automationRules = rules;
  save(store);
  return rules;
}
