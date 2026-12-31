import { z } from "zod";

/**
 * Validasi environment fail-fast: aplikasi menolak jalan bila konfigurasi
 * wajib tidak lengkap. Pesan error hanya menyebut nama variabel, tidak
 * pernah nilai secret.
 */
const isTestEnv = process.env.NODE_ENV === "test" || process.env.VITEST === "true";
export const envSchema = z.object({
  DATABASE_URL: isTestEnv
    ? z.string().optional()
    : z
        .string()
        .min(1, "DATABASE_URL wajib diisi")
        .refine((v) => v.startsWith("postgresql://") || v.startsWith("postgres://"), {
          message: "DATABASE_URL harus diawali postgresql://",
        }),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().url().optional(),
  SUPER_ADMIN_EMAIL: z.string().email().optional(),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET minimal 32 karakter").optional(),
  APP_COMMIT_SHA: z.string().optional(),
  INBOX_BRIDGE_SECRET: z.string().optional(),
  WAPULSE_API_URL: z.string().url().optional(),
  CAKRA_INBOX_DATA_DIR: z.string().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

let cached: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => i.path.join(".") || "(env)").join(", ");
    throw new Error(`Konfigurasi environment tidak valid: ${names}`);
  }
  cached = parsed.data;
  return cached;
}

/** Google OAuth lengkap hanya bila keempat variabel terisi. */
export function googleConfigured(): boolean {
  const e = getEnv();
  return Boolean(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET && e.GOOGLE_REDIRECT_URI && e.SUPER_ADMIN_EMAIL);
}

/** Commit hash build untuk /health (0 bila tidak diset di lingkungan ini). */
export function appCommitSha(): string {
  return (process.env.APP_COMMIT_SHA || "").trim() || "unknown";
}
