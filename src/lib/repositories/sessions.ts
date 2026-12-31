import { getDb } from "@/lib/db";

/** Repository Session — token hanya disimpan sebagai hash SHA-256. */
export function createSession(userId: string, tokenHash: string, expiresAt: Date) {
  return getDb().session.create({ data: { userId, tokenHash, expiresAt } });
}

export function findSessionWithUser(tokenHash: string) {
  return getDb().session.findUnique({
    where: { tokenHash },
    include: { user: true },
  });
}

export function deleteSession(tokenHash: string) {
  return getDb().session.deleteMany({ where: { tokenHash } });
}

export function deleteUserSessions(userId: string) {
  return getDb().session.deleteMany({ where: { userId } });
}
