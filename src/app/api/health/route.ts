import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { appCommitSha } from "@/lib/env";
import { getWaStatus, ensureWaStarted } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

/**
 * GET /health — 200 bila komponen wajib (database) sehat, 503 bila tidak.
 * WhatsApp dilaporkan sebagai status tanpa menggagalkan health database.
 */
export async function GET() {
  let dbOk = false;
  try {
    await getDb().$queryRaw`SELECT 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }
  void ensureWaStarted().catch(() => null);
  const wa = getWaStatus();
  const body = {
    ok: dbOk,
    db: dbOk ? "ok" : "down",
    whatsapp: wa.state,
    version: process.env.npm_package_version || "0.1.0",
    commit: appCommitSha(),
  };
  return NextResponse.json(body, { status: dbOk ? 200 : 503 });
}
