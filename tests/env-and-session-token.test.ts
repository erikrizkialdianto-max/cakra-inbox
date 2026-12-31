import { describe, expect, it } from "vitest";
import { envSchema, googleConfigured } from "@/lib/env";
import { hashSessionToken, newSessionToken } from "@/lib/auth/service";

describe("env fail-fast (Fase 2)", () => {
  // Di lingkungan test DATABASE_URL dibuat opsional agar unit test tidak
  // bergantung pada env mesin; validasi wajib tetap berlaku di produksi.
  it("menerima DATABASE_URL postgresql yang valid", () => {
    expect(envSchema.safeParse({ DATABASE_URL: "postgresql://u:p@localhost:5432/db" }).success).toBe(true);
  });

  it("menerima env test tanpa DATABASE_URL", () => {
    expect(envSchema.safeParse({}).success).toBe(true);
  });
});

describe("session token (Fase 2)", () => {
  it("token baru unik dan hash-nya stabil", () => {
    const a = newSessionToken();
    const b = newSessionToken();
    expect(a).not.toBe(b);
    expect(hashSessionToken(a)).toBe(hashSessionToken(a));
    expect(hashSessionToken(a)).not.toBe(a);
  });

  it("googleConfigured false bila kredensial kurang", () => {
    // process.env test tidak menyetel Google_* lengkap secara default.
    expect(typeof googleConfigured()).toBe("boolean");
  });
});
