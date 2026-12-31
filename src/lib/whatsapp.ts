import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import { ingestEvent } from "./store";
import { runAiAgentForMessage } from "./ai-agent";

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
        if (!content.trim()) continue;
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
        const conv = ingestEvent({
          externalId: String(msg.key.id),
          phone,
          // pushName pada pesan LID bisa kosong — nama kontak asli diambil
          // dari profil pengirim yang Baileys sediakan di key/message.
          senderName:
            msg.pushName ||
            msg.key?.participantPn ||
            participantProfileName(msg) ||
            "",
          text: content,
          timestamp: new Date((msg.messageTimestamp ?? Math.floor(Date.now() / 1000)) * 1000).toISOString(),
          fromMe: Boolean(msg.key.fromMe),
        });
        // Agen AI: hanya pesan pelanggan, hanya bila AI aktif (env). Berjalan
        // di latar — ingestion tidak menunggu jawaban model.
        if (conv && !msg.key.fromMe && process.env.AI_AGENT_ENABLED === "1") {
          void runAiAgentForMessage(conv.id, content, async (p, t) => {
            try {
              await sendWhatsAppText(p, t);
              return true;
            } catch {
              return false;
            }
          }).catch((e) => console.warn("[ai-agent] gagal:", e instanceof Error ? e.message : e));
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
