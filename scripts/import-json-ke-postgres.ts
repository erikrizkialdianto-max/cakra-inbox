/**
 * Impor sekali jalan store JSON lama (data/conversations.json) ke PostgreSQL.
 * Berkas JSON TIDAK diubah/dihapus — tetap jadi cadangan. Jalankan:
 *   npx tsx scripts/import-json-ke-postgres.ts [--force]
 * Tanpa --force, berhenti bila tabel percakapan sudah terisi.
 */
import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
config({ path: ".env.local" });
config();

interface LegacyShape {
  seq: number;
  seen: string[];
  conversations: Array<Record<string, unknown> & { messages: Array<Record<string, unknown>> }>;
  automationRules?: Array<Record<string, unknown> & { enabled: boolean }>;
}

async function main(): Promise<void> {
  const { getDb } = await import("../src/lib/db");
  const { disconnectDb } = await import("../src/lib/db-disconnect");
  const db = getDb();
  const force = process.argv.includes("--force");

  const existing = await db.conversation.count();
  if (existing > 0 && !force) {
    console.log(`DB sudah berisi ${existing} percakapan — lewati (pakai --force untuk menimpa).`);
    await disconnectDb();
    return;
  }

  const dataDir = process.env.CAKRA_INBOX_DATA_DIR || path.join(process.cwd(), "data");
  const file = path.join(dataDir, "conversations.json");
  const legacy = JSON.parse(fs.readFileSync(file, "utf8")) as LegacyShape;
  console.log(`sumber: ${file} (${legacy.conversations.length} percakapan, ${legacy.seen.length} seen)`);

  await db.$transaction(async (tx) => {
    if (force) {
      await tx.message.deleteMany();
      await tx.conversation.deleteMany();
      await tx.seenEvent.deleteMany();
    }
    for (const c of legacy.conversations) {
      const messages = (c.messages as Array<{ id: string; role: string; text: string; time: string; at?: string }>).map(
        (m) => ({
          externalId: m.id,
          role: m.role,
          text: m.text,
          time: m.time,
          at: m.at ? new Date(m.at) : null,
        }),
      );
      await tx.conversation.create({
        data: {
          id: String(c.id),
          phone: String(c.phone),
          customer: String(c.customer ?? c.phone),
          city: String(c.city ?? ""),
          source: String(c.source ?? "MANUAL"),
          category: String(c.category ?? "Lainnya"),
          status: String(c.status ?? "new"),
          intent: String(c.intent ?? "baru"),
          assignee: String(c.assignee ?? "Belum ditugaskan"),
          labels: Array.isArray(c.labels) ? (c.labels as string[]) : [],
          unread: Number(c.unread ?? 0),
          lastAt: String(c.lastAt ?? ""),
          pendingAiDraft: (c.pendingAiDraft as never) ?? undefined,
          csat: typeof c.csat === "number" ? c.csat : null,
          messages: { create: messages },
        },
      });
    }
    await tx.seenEvent.createMany({
      data: legacy.seen.map((externalId) => ({ externalId })),
      skipDuplicates: true,
    });
    if (legacy.automationRules?.length) {
      await tx.automationRuleSetting.deleteMany();
      await tx.automationRuleSetting.createMany({
        data: legacy.automationRules.map((r, i) => ({
          id: String(r.id),
          name: String(r.name ?? r.id),
          triggerLabel: String(r.triggerLabel ?? ""),
          action: String(r.action ?? ""),
          enabled: r.enabled,
          sort: i,
        })),
      });
    }
  });
  console.log(`impor selesai: ${legacy.conversations.length} percakapan masuk PostgreSQL`);
  await disconnectDb();
}

main().catch((e) => {
  console.error("impor gagal:", e instanceof Error ? e.message : e);
  process.exit(1);
});
