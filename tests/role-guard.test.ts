import { describe, expect, it } from "vitest";
import {
  PERAN_BOLEH_KELOLA_SETTING,
  PERAN_BOLEH_PAIRING,
  PERAN_BOLEH_SETUJUI_DRAF,
  bolehPeran,
} from "../src/lib/auth/roles";

describe("matriks role Fase 1", () => {
  it("setujui draf: SA/SUP/CS boleh, SALES tidak", () => {
    expect(bolehPeran("SUPER_ADMIN", PERAN_BOLEH_SETUJUI_DRAF)).toBe(true);
    expect(bolehPeran("SUPERVISOR", PERAN_BOLEH_SETUJUI_DRAF)).toBe(true);
    expect(bolehPeran("CS", PERAN_BOLEH_SETUJUI_DRAF)).toBe(true);
    expect(bolehPeran("SALES", PERAN_BOLEH_SETUJUI_DRAF)).toBe(false);
    expect(bolehPeran(undefined, PERAN_BOLEH_SETUJUI_DRAF)).toBe(false);
  });

  it("kelola setting: hanya SA/SUP", () => {
    expect(bolehPeran("SUPER_ADMIN", PERAN_BOLEH_KELOLA_SETTING)).toBe(true);
    expect(bolehPeran("SUPERVISOR", PERAN_BOLEH_KELOLA_SETTING)).toBe(true);
    expect(bolehPeran("CS", PERAN_BOLEH_KELOLA_SETTING)).toBe(false);
    expect(bolehPeran("SALES", PERAN_BOLEH_KELOLA_SETTING)).toBe(false);
  });

  it("pairing WA: hanya SA", () => {
    expect(bolehPeran("SUPER_ADMIN", PERAN_BOLEH_PAIRING)).toBe(true);
    expect(bolehPeran("SUPERVISOR", PERAN_BOLEH_PAIRING)).toBe(false);
    expect(bolehPeran("CS", PERAN_BOLEH_PAIRING)).toBe(false);
  });
});
