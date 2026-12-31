import { getDb } from "@/lib/db";

/** Audit event keamanan (tanpa isi pesan/token). Kegagalan audit tidak menggagalkan aksi utama. */
export async function recordAudit(event: string, outcome: string, userId?: string | null): Promise<void> {
  try {
    await getDb().auditLog.create({ data: { event, outcome, userId: userId ?? null } });
  } catch {
    /* audit best-effort */
  }
}
