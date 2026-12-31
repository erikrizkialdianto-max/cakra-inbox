/**
 * Buat user login lokal dengan role (SUPER_ADMIN/SUPERVISOR/CS/SALES).
 * Password dari env USER_PASSWORD (min 12 karakter) — tidak ada default.
 * Jalankan:
 *   USER_PASSWORD=... npx tsx scripts/buat-user.ts <email> <nama> <ROLE>
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

const ROLE_VALID = ["SUPER_ADMIN", "SUPERVISOR", "CS", "SALES"] as const;
type Role = (typeof ROLE_VALID)[number];

async function main(): Promise<void> {
  const [emailRaw, name, roleRaw] = process.argv.slice(2);
  const email = (emailRaw || "").trim().toLowerCase();
  const password = process.env.USER_PASSWORD || "";
  const role = (roleRaw || "CS") as Role;
  if (!email || !name || !ROLE_VALID.includes(role)) {
    console.error("pakai: buat-user.ts <email> <nama> <SUPER_ADMIN|SUPERVISOR|CS|SALES>");
    process.exit(2);
  }
  if (password.length < 12) {
    console.error("USER_PASSWORD wajib diisi (min 12 karakter).");
    process.exit(2);
  }
  const { findUserByEmail, createLocalUser } = await import("../src/lib/repositories/users");
  const { hashPassword } = await import("../src/lib/auth/passwords");
  const { disconnectDb } = await import("../src/lib/db-disconnect");

  const existing = await findUserByEmail(email);
  if (existing) {
    console.log(`user sudah ada: ${email} (${existing.role}) — tidak dibuat ulang`);
    await disconnectDb();
    return;
  }
  const created = await createLocalUser({
    email,
    name,
    passwordHash: hashPassword(password),
    role,
  });
  console.log(`user dibuat: ${created.email} role=${created.role}`);
  await disconnectDb();
}

main().catch((e) => {
  console.error("buat-user gagal:", e instanceof Error ? e.message : e);
  process.exit(1);
});
