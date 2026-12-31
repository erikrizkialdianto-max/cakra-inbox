import crypto from "node:crypto";
import { getEnv } from "@/lib/env";
import { recordAudit } from "@/lib/repositories/audit";
import { createSession, deleteSession, findSessionWithUser } from "@/lib/repositories/sessions";
import { createLocalUser, createUser, findUserByEmail, findUserByGoogleSubject } from "@/lib/repositories/users";
import { logEvent } from "@/lib/logging";
import { dummyHash, hashPassword, verifyPassword } from "./passwords";

export type UserRole = "SUPER_ADMIN" | "SUPERVISOR" | "CS" | "SALES";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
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
  return { id: row.user.id, email: row.user.email, name: row.user.name, role: row.user.role as UserRole };
}

/**
 * Login password lokal (pilot tanpa Google): verifikasi scrypt selalu
 * dijalankan — termasuk user tak ditemukan — agar waktu respons tidak
 * membocorkan email mana yang terdaftar.
 */
export async function loginWithPassword(
  emailRaw: string,
  password: string,
): Promise<SessionUser | null> {
  const email = (emailRaw || "").trim().toLowerCase();
  const user = await findUserByEmail(email).catch(() => null);
  const stored = user?.passwordHash ?? dummyHash();
  const ok = verifyPassword(password || "", stored);
  if (!user || !ok || !user.isActive) {
    await recordAudit("auth.local.failed", "invalid", user?.id ?? null);
    logEvent("warn", "auth.local.failed", { outcome: "invalid" });
    return null;
  }
  const sessionUser: SessionUser = { id: user.id, email: user.email, name: user.name, role: user.role as UserRole };
  await recordAudit("auth.local.success", "success", user.id);
  logEvent("info", "auth.local.success", { userId: user.id });
  return sessionUser;
}

/** Buat Super Admin lokal pertama (dari env LOCAL_LOGIN_*), idempoten. */
export async function seedLocalSuperAdmin(): Promise<"created" | "exists" | "skipped"> {
  const email = (process.env.LOCAL_LOGIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.LOCAL_LOGIN_PASSWORD || "";
  const name = (process.env.LOCAL_LOGIN_NAME || "Super Admin").trim();
  if (!email || password.length < 12) return "skipped";
  const existing = await findUserByEmail(email).catch(() => null);
  if (existing) return "exists";
  const created = await createLocalUser({ email, name, passwordHash: hashPassword(password) });
  await recordAudit("auth.local.user_created", "success", created.id);
  logEvent("info", "auth.local.user_created", { userId: created.id });
  return "created";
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
  return { id: user.id, email: user.email, name: user.name, role: user.role as UserRole };
}
