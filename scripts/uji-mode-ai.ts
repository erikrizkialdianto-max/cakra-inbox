/**
 * Uji mode AI per percakapan: mati tidak membuat draf; draf membuat pending.
 * Percakapan uji dibuat lalu dihapus. Jalankan: npx tsx scripts/uji-mode-ai.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

async function main(): Promise<void> {
  const { ingestEvent, getConversation, updateConversation } = await import("../src/lib/store");
  const { draftAiReplyForMessage, perluHandover } = await import("../src/lib/ai-agent");
  const { getDb } = await import("../src/lib/db");
  const { disconnectDb } = await import("../src/lib/db-disconnect");
  const db = getDb();
  const stamp = Date.now();

  console.log("handover komplain:", perluHandover("saya mau komplain barang rusak"));
  console.log("handover tanya katalog:", perluHandover("info katalog produk dong"));

  const conv = await ingestEvent({
    externalId: `uji-mode-${stamp}`,
    phone: "6289990003339",
    senderName: "Uji Mode AI",
    text: "Halo, info syarat jadi agen (Ref: IG)",
    timestamp: new Date().toISOString(),
    fromMe: false,
  });
  if (!conv) throw new Error("ingest gagal");
  console.log("mode awal:", conv.aiMode);

  await updateConversation(conv.id, { aiMode: "mati" });
  const mati = await draftAiReplyForMessage(conv.id, "Halo, info syarat jadi agen");
  const sesudahMati = await getConversation(conv.id);
  console.log("mode mati:", mati.reason, "pending:", sesudahMati?.pendingAiDraft ? "ADA" : "tidak ada");

  await updateConversation(conv.id, { aiMode: "draf" });
  const draf = await draftAiReplyForMessage(conv.id, "Halo, info syarat jadi agen area Malang");
  const sesudahDraf = await getConversation(conv.id);
  console.log("mode draf:", draf.reason, "status:", sesudahDraf?.status, "pending:", sesudahDraf?.pendingAiDraft ? "ADA" : "tidak ada");
  if (sesudahDraf?.pendingAiDraft) {
    console.log("teks draf:", sesudahDraf.pendingAiDraft.text.slice(0, 300));
    console.log("sitasi:", sesudahDraf.pendingAiDraft.citations, "skor:", sesudahDraf.pendingAiDraft.confidence, "fallback:", sesudahDraf.pendingAiDraft.fallback ?? false);
  }

  await db.conversation.delete({ where: { id: conv.id } });
  console.log("percakapan uji dihapus");
  await disconnectDb();
}

main().catch((e) => {
  console.error("uji mode AI gagal:", e instanceof Error ? e.message : e);
  process.exit(1);
});
