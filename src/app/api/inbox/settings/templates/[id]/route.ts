import { NextResponse } from "next/server";
import { isApiUser, requireRole } from "@/lib/auth/guard";
import { PERAN_BOLEH_KELOLA_SETTING } from "@/lib/auth/roles";
import { deleteCannedResponse } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(PERAN_BOLEH_KELOLA_SETTING);
  if (!isApiUser(auth)) return auth;
  const { id } = await params;
  const templates = await deleteCannedResponse(id);
  return NextResponse.json({ ok: true, templates });
}
