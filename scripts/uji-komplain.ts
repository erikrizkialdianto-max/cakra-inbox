/**
 * Uji jalur komplain: intent komplain, status followup, tanpa draf AI.
 * Percakapan uji dibuat lalu dihapus. Jalankan: npx tsx scripts/uji-komplain.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

async function main(): Promise<void> {
  const { ingestEvent, getConversation } = await import("../src/lib/store");
  const { draftAiReplyForMessage } = await import("../src/lib/ai-agent");
  const { getDb } = await import("../src/lib/db");
  const { disconnectDb } = await import("../src/lib/db-disconnect");
  const db = getDb();

  const conv = await ingestEvent({
    externalId: `uji-komplain-${Date.now()}`,
    phone: "6289990005551",
    senderName: "Uji Komplain",
    text: "saya mau komplain soal syarat agen, sangat kecewa",
    timestamp: new Date().toISOString(),
    fromMe: false,
  });
  console.log("intent:", conv?.intent, "status:", conv?.status, "label:", conv?.labels);
  const outcome = conv ? await draftAiReplyForMessage(conv.id, "saya mau komplain soal syarat agen") : null;
  const sesudah = conv ? await getConversation(conv.id) : null;
  console.log("draf:", outcome?.reason, "pending:", sesudah?.pendingAiDraft ? "ADA" : "tidak ada");

  if (conv) await db.conversation.delete({ where: { id: conv.id } }).catch(() => undefined);
  console.log("percakapan uji dihapus");
  await disconnectDb();
}

main().catch((e) => {
  console.error("uji komplain gagal:", e instanceof Error ? e.message : e);
  process.exit(1);
});
