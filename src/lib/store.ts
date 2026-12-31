import type { Conversation } from "./types";
import { classifyIncoming } from "./classify";

/**
 * Store percakapan in-memory (MVP gateway). Satu proses Node menampungnya;
 * restart proses mengosongkan data demo — persistensi database menyusul
 * sebagai langkah berikutnya. Idempoten per externalId (webhook retry aman).
 */
const byPhone = new Map<string, Conversation>();
const seenExternalIds = new Set<string>();
let seq = 0;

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
  if (seenExternalIds.has(evt.externalId)) return null;
  seenExternalIds.add(evt.externalId);

  const existing = byPhone.get(evt.phone);
  const time = fmtTime(evt.timestamp);
  if (existing) {
    existing.messages.push({
      id: evt.externalId,
      role: evt.fromMe ? "agent" : "customer",
      text: evt.text,
      time,
    });
    existing.lastAt = time;
    if (!evt.fromMe) existing.unread += 1;
    return existing;
  }

  const classified = classifyIncoming(evt.text);
  const conv: Conversation = {
    id: `c${++seq}`,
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
  byPhone.set(evt.phone, conv);
  return conv;
}

export function listConversations(): Conversation[] {
  return [...byPhone.values()].sort((a, b) => b.id.localeCompare(a.id));
}

export function getConversation(id: string): Conversation | null {
  return [...byPhone.values()].find((c) => c.id === id) ?? null;
}

export function appendAgentMessage(id: string, text: string): Conversation | null {
  const conv = getConversation(id);
  if (!conv) return null;
  conv.messages.push({
    id: `local-${Date.now()}`,
    role: "agent",
    text,
    time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
  });
  conv.status = "human";
  conv.unread = 0;
  conv.lastAt = conv.messages[conv.messages.length - 1].time;
  return conv;
}
