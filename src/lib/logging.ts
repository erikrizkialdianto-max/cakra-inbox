/**
 * Structured JSON logger: hanya field aman (tanpa token, isi pesan, atau
 * nomor lengkap). Dipakai service layer untuk jejak operasional.
 */
export interface LogFields {
  [key: string]: string | number | boolean | null | undefined;
}

export function logEvent(level: "info" | "warn" | "error", event: string, fields: LogFields = {}): void {
  const record = { ts: new Date().toISOString(), level, event, ...fields };
  const line = JSON.stringify(record);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
