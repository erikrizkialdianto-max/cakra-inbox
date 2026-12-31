import crypto from "node:crypto";
import { getEnv } from "@/lib/env";
import { recordAudit } from "@/lib/repositories/audit";
import { createSession, deleteSession, findSessionWithUser } from "@/lib/repositories/sessions";
import { createUser, findUserByEmail, findUserByGoogleSubject } from "@/lib/repositories/users";
import { logEvent } from "@/lib/logging";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "SUPER_ADMIN";
}

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function newSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/** Terbitkan sesi untuk user yang sudah terverifikasi provider-nya. */
export async function issueSession(user: SessionUser): Promise<{ token: string; expiresAt: Date }> {
  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await createSession(user.id, hashSessionToken(token), expiresAt);
  await recordAudit("auth.session.issued", "success", user.id);
  logEvent("info", "auth.session.issued", { userId: user.id });
  return { token, expiresAt };
}

/** Validasi token sesi; user nonaktif atau kedaluwarsa ditolak. */
export async function verifySessionToken(token: string | null | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const row = await findSessionWithUser(hashSessionToken(token)).catch(() => null);
  if (!row || row.expiresAt.getTime() <= Date.now() || !row.user.isActive) return null;
  return { id: row.user.id, email: row.user.email, name: row.user.name, role: row.user.role };
}

export async function revokeSession(token: string | null | undefined, userId?: string | null): Promise<void> {
  if (!token) return;
  await deleteSession(hashSessionToken(token)).catch(() => null);
  await recordAudit("auth.session.revoked", "success", userId);
  if (userId) logEvent("info", "auth.session.revoked", { userId });
}

export interface GoogleProfile {
  subject: string;
  email: string;
  name: string;
}

/**
 * Terima profil Google yang sudah diverifikasi server. Hanya email pada
 * allowlist SUPER_ADMIN_EMAIL yang boleh masuk; user baru dibuat sekali.
 */
export async function acceptGoogleProfile(profile: GoogleProfile): Promise<SessionUser> {
  const allowed = (getEnv().SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
  const email = profile.email.trim().toLowerCase();

  let user = await findUserByGoogleSubject(profile.subject).catch(() => null);
  if (!user) user = await findUserByEmail(email).catch(() => null);

  if (!user) {
    if (!allowed || email !== allowed) {
      await recordAudit("auth.google.denied", "not-allowlisted");
      logEvent("warn", "auth.google.denied", { outcome: "not-allowlisted" });
      throw new Error("Akun Google ini tidak ada di allowlist Super Admin.");
    }
    user = await createUser({ email, name: profile.name || email, googleSubject: profile.subject });
    await recordAudit("auth.user.created", "success", user.id);
  }

  if (!user.isActive) {
    await recordAudit("auth.google.denied", "inactive", user.id);
    throw new Error("Akun dinonaktifkan.");
  }
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}
