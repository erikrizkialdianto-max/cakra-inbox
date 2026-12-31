import fs from "node:fs";
import path from "node:path";

/**
 * Penyimpanan berkas media lokal (data/media/<kunci>/<berkas>).
 * Kunci = nomor lawan bicara. Batas ukuran ditegakkan pemanggil (route).
 */
const MEDIA_DIR = process.env.CAKRA_INBOX_MEDIA_DIR || path.join(process.cwd(), "data", "media");

export const MAKS_UKURAN_MEDIA = 10 * 1024 * 1024; // 10 MB

const MIME_PER_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ogg: "audio/ogg",
  opus: "audio/opus",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  txt: "text/plain",
};

export function mimeDariExt(ext: string): string {
  return MIME_PER_EXT[ext.toLowerCase().replace(".", "")] || "application/octet-stream";
}

export function extDariNama(nama: string): string {
  const ext = path.extname(nama).toLowerCase();
  return ext.length > 1 && ext.length <= 6 ? ext : ".bin";
}

/** Nama berkas aman dari nama asli (tanpa path/spasi liar). */
export function namaAman(nama: string): string {
  const dasar = path.basename(nama).replace(/[^\w.\-]+/g, "_");
  return dasar.slice(0, 80) || "berkas";
}

export function simpanMedia(kunci: string, namaBerkas: string, buffer: Buffer): string {
  const dir = path.join(MEDIA_DIR, kunci);
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, namaBerkas);
  fs.writeFileSync(target, buffer);
  return target;
}

export function pathMedia(kunci: string, namaBerkas: string): string | null {
  const amanKunci = path.basename(kunci);
  const amanNama = path.basename(namaBerkas);
  const target = path.join(MEDIA_DIR, amanKunci, amanNama);
  const akar = path.resolve(MEDIA_DIR);
  if (!path.resolve(target).startsWith(akar + path.sep)) return null;
  return target;
}

export function urlMedia(kunci: string, namaBerkas: string): string {
  return `/api/inbox/media/${encodeURIComponent(kunci)}/${encodeURIComponent(namaBerkas)}`;
}
