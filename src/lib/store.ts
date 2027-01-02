import { Prisma } from "@prisma/client";
import { getDb } from "./db";
import { classifyIncoming } from "./classify";
import { AUTOMATION_RULES, CANNED_RESPONSES, SALES_AREAS } from "./data";
import { publishInboxEvent } from "./event-bus";
import type { AiMode, AutomationRule, Conversation, ConvStatus, DeliveryStatus, Message } from "./types";

/**
 * Store percakapan di PostgreSQL (Prisma) — Fase 3. Sebelumnya berkas JSON
 * `data/conversations.json`; migrasi sekali jalan lewat
 * `npx tsx scripts/import-json-ke-postgres.ts` (berkas JSON tidak diubah).
 * Sumber kebenaran kini tabel Conversation/Message/SeenEvent/
 * AutomationRuleSetting di database `cakra_inbox` (PostgreSQL portabel lokal).
 */

export interface IncomingEvent {
  externalId: string;
  phone: string;
  senderName: string;
  text: string;
  timestamp: string;
  fromMe: boolean;
  media?: { mediaType: "image" | "document" | "audio"; mediaUrl: string; mediaName?: string };
}

const fmtTime = (iso: string): string =>
  new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

type ConvRow = Prisma.ConversationGetPayload<{ include: { messages: true; notes: true } }>;

function toConversation(row: ConvRow): Conversation {
  const messages: Message[] = [...row.messages]
    .sort((a, b) => a.seq - b.seq)
    .map((m) => ({
      id: m.externalId,
      role: m.role as Message["role"],
      text: m.text,
      deliveryStatus: m.deliveryStatus as DeliveryStatus,
      mediaType: (m.mediaType as Message["mediaType"]) ?? undefined,
      mediaUrl: m.mediaUrl ?? undefined,
      mediaName: m.mediaName ?? undefined,
      time: m.time,
      at: m.at ? m.at.toISOString() : undefined,
    }));
  return {
    id: row.id,
    customer: row.customer,
    phone: row.phone,
    city: row.city,
    source: row.source as Conversation["source"],
    category: row.category as Conversation["category"],
    status: row.status as ConvStatus,
    intent: row.intent as Conversation["intent"],
    assignee: row.assignee,
    assigneeId: row.assigneeId,
    aiMode: (row.aiMode as AiMode) ?? "draf",
    notes: [...row.notes]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((n) => ({ id: n.id, authorName: n.authorName, text: n.text, createdAt: n.createdAt.toISOString() })),
    labels: [...row.labels],
    unread: row.unread,
    lastAt: row.lastAt,
    messages,
    pendingAiDraft:
      row.pendingAiDraft && typeof row.pendingAiDraft === "object"
        ? (row.pendingAiDraft as Conversation["pendingAiDraft"])
        : undefined,
    csat: (row.csat as Conversation["csat"]) ?? undefined,
  };
}

const includeMessages = {
  include: {
    messages: { orderBy: { seq: "asc" as const } },
    notes: { orderBy: { createdAt: "asc" as const } },
  },
};

export async function ingestEvent(evt: IncomingEvent): Promise<Conversation | null> {
  const db = getDb();
  // Dedup global per externalId — aman dari pesan bersamaan (unique constraint).
  try {
    await db.seenEvent.create({ data: { externalId: evt.externalId } });
  } catch {
    return null; // sudah pernah diingest
  }
  const time = fmtTime(evt.timestamp);
  const at = new Date(evt.timestamp);

  let row = await db.conversation.findUnique({ where: { phone: evt.phone }, ...includeMessages });
  if (!row) {
    if (evt.fromMe) return null; // balasan kita sendiri tidak membuka percakapan baru
    const classified = classifyIncoming(evt.text);
    // Routing area otomatis (aturan r3): kota terbaca -> sales supervisor area.
    let assigneeAwal = "Belum ditugaskan";
    let labelsAwal = classified.labels;
    try {
      const aturan = await listAutomationRules();
      if (classified.city && aturan.find((r) => r.id === "r3")?.enabled) {
        const area = await cariAreaUntukKota(classified.city);
        if (area) {
          assigneeAwal = area.supervisor;
          labelsAwal = [...new Set([...labelsAwal, "routing-area"])];
        }
      }
    } catch {
      /* routing gagal tidak boleh menggagalkan ingest */
    }
    try {
      row = await db.conversation.create({
        data: {
          // ID warisan c<N> dipertahankan dari store JSON lama bila tersedia urutannya;
          // percakapan baru memakai cuid agar bebas tabrakan antar-proses.
          id: `c${evt.phone}-${Date.now().toString(36)}`,
          customer: evt.senderName?.trim() || evt.phone,
          phone: evt.phone,
          city: classified.city,
          source: classified.source,
          category: classified.category,
          status: classified.intent === "komplain" ? "followup" : "new",
          intent: classified.intent,
          assignee: assigneeAwal,
          labels: labelsAwal,
          unread: 1,
          lastAt: time,
          messages: {
            create: {
              externalId: evt.externalId,
              role: "customer",
              text: evt.text,
              deliveryStatus: "masuk",
              mediaType: evt.media?.mediaType,
              mediaUrl: evt.media?.mediaUrl,
              mediaName: evt.media?.mediaName,
              time,
              at,
            },
          },
        },
        ...includeMessages,
      });
    } catch {
      // Balapan dua proses membuat nomor yang sama: ambil yang menang.
      row = await db.conversation.findUnique({ where: { phone: evt.phone }, ...includeMessages });
      if (!row) throw new Error(`gagal membuat percakapan untuk ${evt.phone}`);
      return toConversation(row);
    }
    console.log(`[cakra-inbox] prospek baru ${row.phone} (${row.source}/${row.category})`);
    publishInboxEvent("conversations");
    return toConversation(row);
  }

  // Dedup echo soket: balasan kita yang sama (teks persis, menit yang sama,
  // sudah tercatat sebagai agent ATAU ai) tidak ditambahkan dua kali.
  if (
    evt.fromMe &&
    row.messages.some((m) => (m.role === "agent" || m.role === "ai") && m.text === evt.text && m.time === time)
  ) {
    return toConversation(row);
  }

  const realName = evt.senderName?.trim();
  const updated = await db.conversation.update({
    where: { id: row.id },
    data: {
      lastAt: time,
      ...(evt.fromMe ? {} : { unread: { increment: 1 } }),
      ...(!evt.fromMe && realName && row.customer === row.phone ? { customer: realName } : {}),
      messages: {
        create: {
          externalId: evt.externalId,
          role: evt.fromMe ? "agent" : "customer",
          text: evt.text,
          deliveryStatus: evt.fromMe ? "terkirim" : "masuk",
          mediaType: evt.media?.mediaType,
          mediaUrl: evt.media?.mediaUrl,
          mediaName: evt.media?.mediaName,
          time,
          at,
        },
      },
    },
    ...includeMessages,
  });
  publishInboxEvent("conversations");
  return toConversation(updated);
}

/**
 * Automasi follow-up (aturan r5): percakapan terbuka yang pesan pelanggan
 * terakhirnya >24 jam tanpa balasan kita menjadi berstatus followup.
 * Dipanggil saat daftar dibaca (skala pilot kecil).
 */
export async function sapukanFollowup(): Promise<void> {
  const aturan = await listAutomationRules();
  if (!aturan.find((r) => r.id === "r5")?.enabled) return;
  const db = getDb();
  const batas = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const kandidat = await db.conversation.findMany({
    where: { status: { in: ["new", "human"] } },
    include: { messages: { orderBy: { seq: "desc" }, take: 5 } },
  });
  for (const c of kandidat) {
    const terakhir = c.messages[0];
    const dariPelanggan = [...c.messages].reverse().find((m) => m.role === "customer");
    if (!terakhir || terakhir.role !== "customer") continue;
    if (!dariPelanggan?.at || dariPelanggan.at > batas) continue;
    await db.conversation.update({ where: { id: c.id }, data: { status: "followup" } });
    console.log(`[cakra-inbox] follow-up >24 jam: ${c.phone}`);
    publishInboxEvent("conversations");
  }
}

export async function listConversations(): Promise<Conversation[]> {
  await sapukanFollowup().catch(() => undefined);
  const db = getDb();
  const rows = await db.conversation.findMany({
    ...includeMessages,
    orderBy: { updatedAt: "desc" },
  });
  return rows.map(toConversation);
}

export async function getConversation(id: string): Promise<Conversation | null> {
  const db = getDb();
  const row = await db.conversation.findUnique({ where: { id }, ...includeMessages });
  return row ? toConversation(row) : null;
}

/** Simpan draf AI yang menunggu persetujuan (tidak dikirim ke WhatsApp). */
export async function setPendingAiDraft(
  id: string,
  draft: { text: string; citations: number; confidence: number; createdAt: string; fallback?: boolean },
): Promise<Conversation | null> {
  const db = getDb();
  try {
    const row = await db.conversation.update({
      where: { id },
      data: { pendingAiDraft: draft, status: "ai-review" },
      ...includeMessages,
    });
    publishInboxEvent("conversations");
    return toConversation(row);
  } catch {
    return null;
  }
}

/** Hapus draf pending (setelah dikirim atau ditolak). */
export async function clearPendingAiDraft(id: string): Promise<void> {
  const db = getDb();
  const row = await db.conversation.findUnique({ where: { id }, select: { pendingAiDraft: true, status: true } });
  if (!row?.pendingAiDraft) return;
  // DbNull, BUKAN undefined: di Prisma `undefined` berarti "jangan ubah
  // kolom ini" sehingga draf tidak pernah terhapus (bug tombol Tolak).
  await db.conversation.update({
    where: { id },
    data: { pendingAiDraft: Prisma.DbNull, ...(row.status === "ai-review" ? { status: "human" } : {}) },
  });
  publishInboxEvent("conversations");
}

/** Ubah status kirim satu pesan keluar (mengirim -> terkirim/gagal). */
export async function setMessageDeliveryStatus(
  externalId: string,
  status: DeliveryStatus,
): Promise<void> {
  const db = getDb();
  await db.message.update({ where: { externalId }, data: { deliveryStatus: status } });
}

export async function appendAgentMessage(
  id: string,
  text: string,
  role: "agent" | "ai" = "agent",
  deliveryStatus: DeliveryStatus = "terkirim",
  media?: { mediaType: "image" | "document" | "audio"; mediaUrl: string; mediaName?: string },
): Promise<Conversation | null> {
  const db = getDb();
  const conv = await getConversation(id);
  if (!conv) return null;
  const now = new Date();
  const time = now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  // Echo soket (fromMe) bisa tiba lebih dulu saat pengiriman berjalan:
  // bila teks yang sama sudah tercatat di menit ini, cukup naikkan labelnya.
  const echo = [...conv.messages].reverse().find(
    (m) => (m.role === "agent" || m.role === "ai") && m.text === text && m.time === time,
  );
  if (echo) {
    await db.message.update({
      where: { externalId: echo.id },
      data: { role, deliveryStatus },
    });
  } else {
    await db.message.create({
      data: {
        externalId: `local-${Date.now()}-${id}`,
        conversationId: id,
        role,
        text,
        deliveryStatus,
        mediaType: media?.mediaType,
        mediaUrl: media?.mediaUrl,
        mediaName: media?.mediaName,
        time,
        at: now,
      },
    });
  }
  const row = await db.conversation.update({
    where: { id },
    data: { status: role === "ai" ? "ai" : "human", unread: 0, lastAt: time },
    ...includeMessages,
  });
  publishInboxEvent("conversations");
  return toConversation(row);
}

export interface ConversationPatch {
  status?: ConvStatus;
  assignee?: string;
  assigneeId?: string | null;
  aiMode?: AiMode;
  labels?: string[];
  csat?: 1 | 2 | 3 | 4 | 5;
  unread?: number;
}

/** Patch status/penugasan/label/CSAT yang tersimpan di server (anti tertimpa polling). */
export async function updateConversation(id: string, patch: ConversationPatch): Promise<Conversation | null> {
  const db = getDb();
  try {
    const row = await db.conversation.update({
      where: { id },
      data: {
        ...(patch.status ? { status: patch.status } : {}),
        ...(patch.assignee !== undefined ? { assignee: patch.assignee } : {}),
        ...(patch.assigneeId !== undefined ? { assigneeId: patch.assigneeId } : {}),
        ...(patch.aiMode !== undefined ? { aiMode: patch.aiMode } : {}),
        ...(patch.labels ? { labels: [...new Set(patch.labels)] } : {}),
        ...(patch.csat ? { csat: patch.csat } : {}),
        ...(patch.unread !== undefined ? { unread: patch.unread } : {}),
      },
      ...includeMessages,
    });
    publishInboxEvent("conversations");
    return toConversation(row);
  } catch {
    return null;
  }
}

/** Catatan internal satu percakapan (terbaru di akhir). */
export async function addConversationNote(
  conversationId: string,
  author: { id: string; name: string },
  text: string,
): Promise<Conversation | null> {
  const db = getDb();
  const conv = await db.conversation.findUnique({ where: { id: conversationId }, select: { id: true } });
  if (!conv) return null;
  await db.conversationNote.create({
    data: { conversationId, authorId: author.id, authorName: author.name, text },
  });
  publishInboxEvent("conversations");
  return getConversation(conversationId);
}

/** Aturan automasi tersimpan di server; seed dari daftar default bila tabel masih kosong. */
export async function listAutomationRules(): Promise<AutomationRule[]> {
  const db = getDb();
  const rows = await db.automationRuleSetting.findMany({ orderBy: { sort: "asc" } });
  if (rows.length > 0) return rows.map(({ sort: _sort, updatedAt: _u, ...r }) => r);
  await db.automationRuleSetting.createMany({
    data: AUTOMATION_RULES.map((r, i) => ({ ...r, sort: i })),
  });
  return [...AUTOMATION_RULES];
}

export interface CannedResponseRow {
  id: string;
  trigger: string;
  text: string;
}

/** Template balasan tersimpan di server; seed dari daftar default bila kosong. */
export async function listCannedResponses(): Promise<CannedResponseRow[]> {
  const db = getDb();
  const rows = await db.cannedResponse.findMany({ orderBy: { sort: "asc" } });
  if (rows.length > 0) return rows.map(({ id, trigger, text }) => ({ id, trigger, text }));
  await db.cannedResponse.createMany({
    data: CANNED_RESPONSES.map((c, i) => ({ ...c, sort: i })),
  });
  const seeded = await db.cannedResponse.findMany({ orderBy: { sort: "asc" } });
  return seeded.map(({ id, trigger, text }) => ({ id, trigger, text }));
}

export async function createCannedResponse(trigger: string, text: string): Promise<CannedResponseRow[]> {
  const db = getDb();
  const maks = await db.cannedResponse.aggregate({ _max: { sort: true } });
  await db.cannedResponse.create({ data: { trigger, text, sort: (maks._max.sort ?? -1) + 1 } });
  publishInboxEvent("settings");
  return listCannedResponses();
}

export async function deleteCannedResponse(id: string): Promise<CannedResponseRow[]> {
  const db = getDb();
  await db.cannedResponse.delete({ where: { id } }).catch(() => undefined);
  publishInboxEvent("settings");
  return listCannedResponses();
}

export interface SalesAreaRow {
  id: string;
  area: string;
  supervisor: string;
  coverage: string;
  cities: string[];
}

/** Wilayah sales tersimpan di server; seed dari daftar default bila kosong. */
export async function listSalesAreas(): Promise<SalesAreaRow[]> {
  const db = getDb();
  const rows = await db.salesAreaSetting.findMany({ orderBy: { sort: "asc" } });
  if (rows.length > 0) return rows;
  await db.salesAreaSetting.createMany({
    data: SALES_AREAS.map((s, i) => ({
      area: s.area,
      supervisor: s.supervisor,
      coverage: s.coverage,
      cities: s.coverage.split(",").map((c) => c.trim()).filter(Boolean),
      sort: i,
    })),
  });
  return db.salesAreaSetting.findMany({ orderBy: { sort: "asc" } });
}

export async function createSalesArea(data: {
  area: string;
  supervisor: string;
  cities: string[];
}): Promise<SalesAreaRow[]> {
  const db = getDb();
  const maks = await db.salesAreaSetting.aggregate({ _max: { sort: true } });
  await db.salesAreaSetting.create({
    data: {
      area: data.area,
      supervisor: data.supervisor,
      cities: data.cities,
      coverage: data.cities.join(", "),
      sort: (maks._max.sort ?? -1) + 1,
    },
  });
  publishInboxEvent("settings");
  return listSalesAreas();
}

export async function deleteSalesArea(id: string): Promise<SalesAreaRow[]> {
  const db = getDb();
  await db.salesAreaSetting.delete({ where: { id } }).catch(() => undefined);
  publishInboxEvent("settings");
  return listSalesAreas();
}

/** Cari wilayah untuk satu kota (case-insensitive, termasuk daftar kota area). */
export async function cariAreaUntukKota(kota: string): Promise<SalesAreaRow | null> {
  const areas = await listSalesAreas();
  const target = kota.trim().toLowerCase();
  return (
    areas.find(
      (a) =>
        a.cities.some((c) => c.toLowerCase() === target) ||
        a.coverage.toLowerCase().split(",").map((c) => c.trim()).includes(target),
    ) ?? null
  );
}

export async function setAutomationRuleEnabled(id: string, enabled: boolean): Promise<AutomationRule[]> {
  const db = getDb();
  await db.automationRuleSetting.upsert({
    where: { id },
    update: { enabled },
    create: { id, name: id, triggerLabel: "", action: "", enabled, sort: 999 },
  });
  publishInboxEvent("settings");
  const rows = await db.automationRuleSetting.findMany({ orderBy: { sort: "asc" } });
  return rows.map(({ sort: _sort, updatedAt: _u, ...r }) => r);
}
