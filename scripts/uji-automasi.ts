/**
 * Uji automasi nyata: routing area saat ingest + sapuan follow-up >24 jam.
 * Percakapan uji dibuat lalu dihapus. Jalankan: npx tsx scripts/uji-automasi.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

async function main(): Promise<void> {
  const { ingestEvent, listConversations } = await import("../src/lib/store");
  const { getDb } = await import("../src/lib/db");
  const { disconnectDb } = await import("../src/lib/db-disconnect");
  const db = getDb();
  const stamp = Date.now();

  const routed = await ingestEvent({
    externalId: `uji-routing-${stamp}`,
    phone: "6289990002228",
    senderName: "Uji Routing",
    text: "Halo, info jadi agen area Malang (Ref: IG)",
    timestamp: new Date().toISOString(),
    fromMe: false,
  });
  console.log("routing:", routed?.city, "->", routed?.assignee, routed?.labels);

  const lama = await ingestEvent({
    externalId: `uji-followup-${stamp}`,
    phone: "6289990002229",
    senderName: "Uji Followup",
    text: "Halo, info daftar agen (Ref: FB)",
    timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    fromMe: false,
  });
  const daftar = await listConversations();
  const hasil = daftar.find((c) => c.id === lama?.id);
  console.log("followup:", hasil?.status);

  for (const c of [routed, lama]) {
    if (c) await db.conversation.delete({ where: { id: c.id } }).catch(() => undefined);
  }
  console.log("percakapan uji dihapus");
  await disconnectDb();
}

main().catch((e) => {
  console.error("uji automasi gagal:", e instanceof Error ? e.message : e);
  process.exit(1);
});
