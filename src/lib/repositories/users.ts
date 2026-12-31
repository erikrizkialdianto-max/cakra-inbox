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

export function createLocalUser(data: {
  email: string;
  name: string;
  passwordHash: string;
  role?: "SUPER_ADMIN" | "SUPERVISOR" | "CS" | "SALES";
}) {
  return getDb().user.create({ data });
}

/** Daftar user aktif minimal (id/nama/email/role) untuk dropdown penugasan. */
export function listActiveUsers() {
  return getDb().user.findMany({
    where: { isActive: true },
    select: { id: true, email: true, name: true, role: true },
    orderBy: { name: "asc" },
  });
}

export function setPasswordHash(id: string, passwordHash: string) {
  return getDb().user.update({ where: { id }, data: { passwordHash } });
}
