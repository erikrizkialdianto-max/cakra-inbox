import { getDb } from "./db";

/** Putuskan pool Prisma (untuk skrip CLI sekali jalan). */
export async function disconnectDb(): Promise<void> {
  await getDb().$disconnect().catch(() => null);
}
