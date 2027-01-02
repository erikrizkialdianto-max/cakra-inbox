export type UserRole = "SUPER_ADMIN" | "SUPERVISOR" | "CS" | "SALES";

/** Fungsi murni matriks hak akses Fase 1 (dipakai guard server + tes). */
export function bolehPeran(role: UserRole | undefined, allowed: UserRole[]): boolean {
  return role !== undefined && allowed.includes(role);
}

export const PERAN_BOLEH_SETUJUI_DRAF: UserRole[] = ["SUPER_ADMIN", "SUPERVISOR", "CS"];
export const PERAN_BOLEH_KELOLA_SETTING: UserRole[] = ["SUPER_ADMIN", "SUPERVISOR"];
export const PERAN_BOLEH_PAIRING: UserRole[] = ["SUPER_ADMIN"];
