import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import {
  appendAgentMessage,
  clearPendingAiDraft,
  getConversation,
  ingestEvent,
  setMessageDeliveryStatus,
} from "./store";
import { draftAiReplyForMessage, perluHandover } from "./ai-agent";
import { namaAman, simpanMedia, urlMedia, MAKS_UKURAN_MEDIA } from "./media";

/**
 * Soket WhatsApp milik CakraInbox sendiri (Baileys): QR pairing tampil di
 * app ini, pesan personal masuk menjadi percakapan prospek (klasifikasi
 * Ref/kota di store), dan balasan agen dikirim dari soket yang sama.
 * Kredensial disimpan di data/baileys-auth (di luar git).
 */
type Status = "offline" | "scanning" | "connected" | "error";

interface WaState {
  status: Status;
  qrDataUrl: string | null;
  phone: string | null;
  sock: unknown;
  starting: boolean;
  intentionalStop: boolean;
  failCount: number;
  lastStartAt: number;
}

const g = globalThis as unknown as { __cakraWa?: WaState };
function state(): WaState {
  g.__cakraWa ??= {
    status: "offline",
    qrDataUrl: null,
    phone: null,
    sock: null,
    starting: false,
    intentionalStop: true,
    failCount: 0,
    lastStartAt: 0,
  };
  return g.__cakraWa;
}

function authDir(): string {
  const custom = process.env.CAKRA_INBOX_AUTH_DIR;
  return custom
    ? path.resolve(custom)
    : path.join(process.cwd(), "data", "baileys-auth");
}

/** Nama profil pengirim dari payload upsert bila pushName kosong. */
function participantProfileName(msg: any): string {
  const candidates = [
    msg?.sender?.pushName,
    msg?.participant?.pushName,
    msg?.key?.pushName,
    msg?.message?.senderKeyDistributionMessage?.senderName,
  ];
  for (const c of candidates) {
    const t = String(c ?? "").trim();
    if (t && !/^\d+$/.test(t)) return t;
  }
  return "";
}

export function getWaStatus() {
  const s = state();
  return { state: s.status, qrDataUrl: s.status === "connected" ? null : s.qrDataUrl, phone: s.phone };
}

/** Instrumen dev: dipanggil dari layout agar soket hidup sejak halaman dimuat. */
export function initWhatsAppFromLayout(): void {
  void ensureWaStarted();
}

async function clearAuthDir(dir: string): Promise<void> {
  try {
    for (const name of await fs.promises.readdir(dir)) {
      await fs.promises.rm(path.join(dir, name), { force: true, recursive: true }).catch(() => null);
    }
  } catch {
    /* belum ada */
  }
}

/** Mulai soket bila belum jalan. Aman dipanggil berulang (polling status). */
export async function ensureWaStarted(): Promise<void> {
  const s = state();
  if (s.sock || s.starting) return;
  // Backoff antarpercobaan agar tidak membuka dua soket beruntun.
  const backoff = Math.min(120_000, 15_000 * 2 ** s.failCount);
  if (Date.now() - s.lastStartAt < backoff) return;
  s.lastStartAt = Date.now();
  s.starting = true;
  s.intentionalStop = false;
  try {
    const mod: any = await import("@whiskeysockets/baileys");
    const makeWASocket = mod.default;
    const { useMultiFileAuthState, DisconnectReason } = mod;
    const dir = authDir();
    fs.mkdirSync(dir, { recursive: true });
    const { state: authState, saveCreds } = await useMultiFileAuthState(dir);

    const sock = makeWASocket({
      auth: authState,
      printQRInTerminal: false,
      browser: mod.Browsers?.macOS?.("Desktop"),
      syncFullHistory: false,
      autoImportGroupHistory: false,
      markOnlineOnConnect: false,
    });
    s.sock = sock;
    s.status = "scanning";

    sock.ev.on("creds.update", saveCreds);
    sock.ev.on("connection.update", async (update: any) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        s.status = "scanning";
        s.qrDataUrl = await QRCode.toDataURL(qr, { margin: 1 }).catch(() => null);
      }
      if (connection === "open") {
        s.failCount = 0;
        s.status = "connected";
        s.qrDataUrl = null;
        s.phone = String(sock.user?.id ?? "").split(":")[0].split("@")[0] || null;
      }
      if (connection === "close") {
        const code = (lastDisconnect?.error as any)?.output?.statusCode;
        const loggedOut = code === DisconnectReason?.loggedOut;
        s.sock = null;
        s.phone = null;
        if (s.intentionalStop) {
          s.status = "offline";
        } else if (loggedOut || code === 515 || code === 408) {
          // Perangkat dicabut / restart wajib pasca-pairing / QR kedaluwarsa:
          // buang kredensial lama agar pairing QR baru dipancarkan.
          if (loggedOut) await clearAuthDir(dir).catch(() => null);
          s.failCount = 0;
          s.lastStartAt = 0;
          s.status = "scanning";
          s.qrDataUrl = null;
          setTimeout(() => void ensureWaStarted(), 1000);
        } else {
          s.failCount += 1;
          s.status = "scanning";
          setTimeout(() => void ensureWaStarted(), 3000);
        }
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }: { messages: any[]; type?: string }) => {
      for (const msg of messages) {
        const jid: string | undefined = msg?.key?.remoteJid;
        // Diagnosa: catat setiap upsert agar penerimaan pesan terlihat di log.
        console.log(
          `[cakra-inbox] upsert type=${type ?? "?"} jid=${jid ?? "-"} fromMe=${Boolean(msg?.key?.fromMe)} id=${msg?.key?.id ?? "-"}`,
        );
        const isPn = jid?.endsWith("@s.whatsapp.net");
        const isLid = jid?.endsWith("@lid");
        if (!jid || (!isPn && !isLid) || !msg?.key?.id) continue;
        const content =
          msg.message?.conversation ||
          msg.message?.extendedTextMessage?.text ||
          "";
        // Media masuk: gambar/dokumen/audio (caption menjadi teks pesan).
        const mediaMsg =
          msg.message?.imageMessage || msg.message?.documentMessage || msg.message?.audioMessage;
        const mediaType: "image" | "document" | "audio" | undefined = msg.message?.imageMessage
          ? "image"
          : msg.message?.documentMessage
            ? "document"
            : msg.message?.audioMessage
              ? "audio"
              : undefined;
        const caption: string =
          msg.message?.imageMessage?.caption || msg.message?.documentMessage?.caption || "";
        const teksPesan = content.trim() || caption.trim();
        if (!teksPesan && !mediaMsg) continue;
        // Nomor HP tujuan: PN langsung; LID dipetakan lewat signalRepository
        // (participantPn / participantAlt), fallback ke digit LID itu sendiri.
        let phone = jid.split("@")[0].split(":")[0];
        if (isLid) {
          const alt: string =
            msg.key.participantAlt || msg.participantPn || msg.key.remoteJidAlt || "";
          if (alt.endsWith("@s.whatsapp.net")) {
            phone = alt.split("@")[0].split(":")[0];
          } else {
            try {
              const mapped = await sock.signalRepository?.lidMapping
                ?.getPNForLID(jid)
                .catch(() => null);
              if (mapped) phone = String(mapped).split("@")[0].split(":")[0];
            } catch {
              /* pakai digit LID apa adanya */
            }
          }
        }
        let mediaMeta:
          | { mediaType: "image" | "document" | "audio"; mediaUrl: string; mediaName?: string }
          | undefined;
        if (mediaMsg && mediaType) {
          try {
            const declared: number | undefined =
              mediaMsg.fileLength?.low ?? (typeof mediaMsg.fileLength === "number" ? mediaMsg.fileLength : undefined);
            if (!declared || declared <= MAKS_UKURAN_MEDIA) {
              const buffer = (await sock.downloadMediaMessage(msg, "buffer")) as Buffer;
              if (buffer && buffer.length <= MAKS_UKURAN_MEDIA) {
                const namaAsli: string =
                  mediaMsg.fileName || `${String(msg.key.id)}${mediaType === "audio" ? ".ogg" : mediaType === "image" ? ".jpg" : ".pdf"}`;
                const namaBerkas = `${String(msg.key.id)}-${namaAman(namaAsli)}`;
                simpanMedia(phone, namaBerkas, buffer);
                mediaMeta = {
                  mediaType,
                  mediaUrl: urlMedia(phone, namaBerkas),
                  mediaName: mediaMsg.fileName || namaBerkas,
                };
              }
            }
          } catch (e) {
            console.warn("[cakra-inbox] unduh media gagal:", e instanceof Error ? e.message : e);
          }
        }
        const labelMedia =
          mediaType === "image" ? "[Gambar]" : mediaType === "document" ? "[Dokumen]" : mediaType === "audio" ? "[Voice note]" : "";
        const conv = await ingestEvent({
          externalId: String(msg.key.id),
          phone,
          media: mediaMeta,
          // pushName pada pesan LID bisa kosong — nama kontak asli diambil
          // dari profil pengirim yang Baileys sediakan di key/message.
          senderName:
            msg.pushName ||
            msg.key?.participantPn ||
            participantProfileName(msg) ||
            "",
          text: teksPesan || labelMedia,
          timestamp: new Date((msg.messageTimestamp ?? Math.floor(Date.now() / 1000)) * 1000).toISOString(),
          fromMe: Boolean(msg.key.fromMe),
        });
        // Agen AI: mode draf (default) hanya menyusun draf menunggu persetujuan.
        // Mode otomatis mengirim langsung HANYA bila bukan kasus handover;
        // handover selalu berhenti di draf untuk petugas.
        if (conv && !msg.key.fromMe && teksPesan && process.env.AI_AGENT_ENABLED === "1") {
          void (async () => {
            const outcome = await draftAiReplyForMessage(conv.id, teksPesan);
            if (!outcome.drafted || !outcome.answer) return;
            const terkini = await getConversation(conv.id);
            if (!terkini || terkini.aiMode !== "otomatis") return;
            if (perluHandover(teksPesan, terkini.intent)) {
              console.log(`[ai-agent] handover, otomatis berhenti (${conv.id})`);
              return;
            }
            const sending = await appendAgentMessage(conv.id, outcome.answer, "ai", "mengirim");
            const messageId = sending?.messages[sending.messages.length - 1]?.id;
            let terkirim = false;
            try {
              await sendWhatsAppText(terkini.phone, outcome.answer);
              terkirim = true;
            } catch {
              terkirim = false;
            }
            if (messageId) await setMessageDeliveryStatus(messageId, terkirim ? "terkirim" : "gagal");
            if (terkirim) await clearPendingAiDraft(conv.id);
          })().catch((e: unknown) => console.warn("[ai-agent] gagal:", e instanceof Error ? e.message : e));
        }
      }
    });
  } catch (e) {
    state().status = "error";
    console.error("[cakra-inbox] gagal start soket:", e instanceof Error ? e.message : e);
  } finally {
    state().starting = false;
  }
}

/** Kirim teks ke nomor prospek lewat soket CakraInbox sendiri. */
export async function sendWhatsAppText(phone: string, text: string): Promise<void> {
  const s = state();
  if (!s.sock || s.status !== "connected") throw new Error("WhatsApp CakraInbox belum terhubung. Pindai QR di halaman Inbox.");
  const jid = phone.endsWith("@s.whatsapp.net") ? phone : `${phone.replace(/[^0-9]/g, "")}@s.whatsapp.net`;
  await (s.sock as any).sendMessage(jid, { text });
}

/** Kirim media (gambar/dokumen/audio) ke nomor prospek lewat soket sendiri. */
export async function sendWhatsAppMedia(
  phone: string,
  buffer: Buffer,
  kind: "image" | "document" | "audio",
  opts: { fileName?: string; mimetype?: string; caption?: string },
): Promise<void> {
  const s = state();
  if (!s.sock || s.status !== "connected") throw new Error("WhatsApp CakraInbox belum terhubung. Pindai QR di halaman Inbox.");
  const jid = phone.endsWith("@s.whatsapp.net") ? phone : `${phone.replace(/[^0-9]/g, "")}@s.whatsapp.net`;
  const caption = opts.caption?.trim() || undefined;
  if (kind === "image") {
    await (s.sock as any).sendMessage(jid, { image: buffer, caption });
  } else if (kind === "audio") {
    await (s.sock as any).sendMessage(jid, {
      audio: buffer,
      ptt: true,
      mimetype: opts.mimetype || "audio/ogg; codecs=opus",
    });
  } else {
    await (s.sock as any).sendMessage(jid, {
      document: buffer,
      fileName: opts.fileName || "berkas",
      mimetype: opts.mimetype || "application/octet-stream",
      caption,
    });
  }
}

/** Putuskan tautan perangkat: stop soket dan buang kredensial. */
export async function logoutWhatsApp(): Promise<void> {
  const s = state();
  s.intentionalStop = true;
  const sock: any = s.sock;
  s.sock = null;
  s.status = "offline";
  s.qrDataUrl = null;
  s.phone = null;
  try {
    sock?.logout?.().catch(() => null);
  } catch {
    /* abaikan */
  }
  await clearAuthDir(authDir()).catch(() => null);
  s.lastStartAt = 0;
  s.failCount = 0;
  void ensureWaStarted();
}
