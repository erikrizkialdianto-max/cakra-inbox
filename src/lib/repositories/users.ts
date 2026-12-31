import { getDb } from "@/lib/db";

/** Repository User — satu-satunya tempat query tabel User menyentuh Prisma. */
export function findUserByEmail(email: string) {
  return getDb().user.findUnique({ where: { email } });
}

export function findUserByGoogleSubject(subject: string) {
  return getDb().user.findUnique({ where: { googleSubject: subject } });
}

export function createUser(data: { email: string; name: string; googleSubject: string }) {
  return getDb().user.create({ data });
}

export function findUserById(id: string) {
  return getDb().user.findUnique({ where: { id } });
}
