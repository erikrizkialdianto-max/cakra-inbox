/**
 * Seed Super Admin lokal pertama dari env LOCAL_LOGIN_* (.env.local).
 * Password tidak pernah dicetak. Jalankan: npx tsx scripts/seed-super-admin.ts
 * Env wajib di .env.local (tidak masuk Git):
 *   LOCAL_LOGIN_EMAIL, LOCAL_LOGIN_PASSWORD (min 12 karakter), LOCAL_LOGIN_NAME (opsional)
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

async function main(): Promise<void> {
  const { seedLocalSuperAdmin } = await import("../src/lib/auth/service");
  const { disconnectDb } = await import("../src/lib/db-disconnect");
  const result = await seedLocalSuperAdmin();
  if (result === "skipped") {
    console.error("LEWATI: LOCAL_LOGIN_EMAIL/LOCAL_LOGIN_PASSWORD (min 12) belum lengkap di .env.local");
    await disconnectDb();
    process.exit(1);
  }
  console.log(result === "created" ? "Super Admin lokal dibuat." : "Super Admin lokal sudah ada — tidak diubah.");
  await disconnectDb();
}

main().catch((e) => {
  console.error("Seed gagal:", e instanceof Error ? e.message : e);
  process.exit(1);
});
