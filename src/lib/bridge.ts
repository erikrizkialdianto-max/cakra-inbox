import crypto from "node:crypto";

/** Secret bersama dengan WaPulse (INBOX_BRIDGE_SECRET di .env kedua app). */
export function bridgeSecret(): string {
  return process.env.INBOX_BRIDGE_SECRET || "";
}

export function sign(body: string): string {
  return crypto.createHmac("sha256", bridgeSecret()).update(body).digest("hex");
}

export function verify(body: string, signature: string | null): boolean {
  const secret = bridgeSecret();
  if (!secret || !signature) return false;
  const expected = sign(body);
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Kirim balasan balasan ke WaPulse untuk diteruskan ke WhatsApp prospek. */
export async function sendViaWaPulse(phone: string, text: string): Promise<boolean> {
  const base = (process.env.WAPULSE_API_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
  if (!bridgeSecret()) return false;
  try {
    const body = JSON.stringify({ phone, text });
    const res = await fetch(base + "/api/inbox/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Inbox-Signature": sign(body) },
      body,
      signal: AbortSignal.timeout(15000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
