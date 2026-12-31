import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { getEnv } from "./env";

// Satu instance Prisma per proses (pola sama seperti WaPulse).
const globalForPrisma = globalThis as unknown as { __cakraPrisma?: PrismaClient };

function createClient(): PrismaClient {
  getEnv(); // fail-fast bila DATABASE_URL hilang/salah format
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

export function getDb(): PrismaClient {
  globalForPrisma.__cakraPrisma ??= createClient();
  return globalForPrisma.__cakraPrisma;
}
