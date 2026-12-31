import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/passwords";

describe("password lokal (scrypt)", () => {
  it("hash yang benar terverifikasi", () => {
    const stored = hashPassword("rahasia-lokal-123");
    expect(stored.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("rahasia-lokal-123", stored)).toBe(true);
  });

  it("password salah ditolak", () => {
    const stored = hashPassword("rahasia-lokal-123");
    expect(verifyPassword("bukan-ini", stored)).toBe(false);
  });

  it("hash rusak/kosong ditolak tanpa exception", () => {
    expect(verifyPassword("apa-saja", "")).toBe(false);
    expect(verifyPassword("apa-saja", null)).toBe(false);
    expect(verifyPassword("apa-saja", "bukan-format-scrypt")).toBe(false);
  });

  it("dua hash untuk password yang sama berbeda (salt acak)", () => {
    expect(hashPassword("sama-sama-123")).not.toBe(hashPassword("sama-sama-123"));
  });
});
