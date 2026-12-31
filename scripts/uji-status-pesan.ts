/**
 * Uji transisi status pesan pada percakapan sementara (dibuat lalu dihapus).
 * Jalankan: npx tsx scripts/uji-status-pesan.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

async function main(): Promise<void> {
  const { ingestEvent, appendAgentMessage, setMessageDeliveryStatus, getConversation } = await import(
    "../src/lib/store"
  );
  const { getDb } = await import("../src/lib/db");
  const { disconnectDb } = await import("../src/lib/db-disconnect");
  const db = getDb();
  const phone = "6289990001117";

  const conv = await ingestEvent({
    externalId: `uji-status-${Date.now()}`,
    phone,
    senderName: "Uji Status",
    text: "Halo, uji status pesan",
    timestamp: new Date().toISOString(),
    fromMe: false,
  });
  if (!conv) throw new Error("ingest gagal");
  console.log("pesan masuk status:", conv.messages[0].deliveryStatus);

  const sending = await appendAgentMessage(conv.id, "Balasan uji", "agent", "mengirim");
  const msg = sending!.messages[sending!.messages.length - 1];
  console.log("append status:", msg.deliveryStatus, "id:", msg.id);

  await setMessageDeliveryStatus(msg.id, "gagal");
  const gagal = await getConversation(conv.id);
  console.log("sesudah gagal:", gagal!.messages[gagal!.messages.length - 1].deliveryStatus);

  await setMessageDeliveryStatus(msg.id, "terkirim");
  const ok = await getConversation(conv.id);
  console.log("sesudah terkirim:", ok!.messages[ok!.messages.length - 1].deliveryStatus);

  await db.conversation.delete({ where: { id: conv.id } });
  console.log("percakapan uji dihapus");
  await disconnectDb();
}

main().catch((e) => {
  console.error("uji status gagal:", e instanceof Error ? e.message : e);
  process.exit(1);
});
