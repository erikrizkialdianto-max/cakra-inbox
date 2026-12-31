import { NextResponse } from "next/server";

/**
 * Rate limit in-memory per proses (pilot lokal). Bukan pengganti Redis —
 * restart proses mereset bucket. Cukup untuk endpoint auth lokal.
 */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= max) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (!v.length || now - v[v.length - 1] > windowMs) buckets.delete(k);
    }
  }
  return true;
}

export function clientIp(req: Request): string {
  const fwd = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  return fwd || "local";
}

/** Kembalikan NextResponse 429 bila limit terlampaui, null bila boleh lanjut. */
export function apiRateLimit(req: Request, bucket: string, max: number, windowMs: number): NextResponse | null {
  if (rateLimit(`${bucket}:${clientIp(req)}`, max, windowMs)) return null;
  return NextResponse.json(
    { ok: false, error: "Terlalu banyak permintaan. Tunggu sebentar." },
    { status: 429, headers: { "Retry-After": String(Math.ceil(windowMs / 1000)) } },
  );
}
