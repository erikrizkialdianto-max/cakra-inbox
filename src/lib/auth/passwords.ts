import crypto from "node:crypto";

/**
 * Hash password lokal dengan scrypt bawaan Node (tanpa dependensi baru).
 * Format: scrypt$N$r$p$saltB64$hashB64 — parameter ikut tersimpan agar
 * dapat dinaikkan di masa depan tanpa migrasi data.
 */
const N = 16384;
const R = 8;
const P = 1;
const KEY_LEN = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, KEY_LEN, { N, r: R, p: P });
  return ["scrypt", N, R, P, salt.toString("base64"), hash.toString("base64")].join("$");
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4], "base64");
  const expected = Buffer.from(parts[5], "base64");
  if (!expected.length) return false;
  let actual: Buffer;
  try {
    actual = crypto.scryptSync(password, salt, expected.length, { N: n, r, p });
  } catch {
    return false;
  }
  return crypto.timingSafeEqual(actual, expected);
}

/** Hash dummy untuk menyamakan waktu respons saat user tidak ditemukan. */
export function dummyHash(): string {
  return hashPassword("pengisi-waktu-" + crypto.randomBytes(8).toString("hex"));
}
