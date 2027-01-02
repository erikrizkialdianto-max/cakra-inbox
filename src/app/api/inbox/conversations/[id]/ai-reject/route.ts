import { NextResponse } from "next/server";
import { isApiUser, requireRole } from "@/lib/auth/guard";
import { PERAN_BOLEH_SETUJUI_DRAF } from "@/lib/auth/roles";
import { clearPendingAiDraft, getConversation } from "@/lib/store";

/** POST tolak draf AI: hapus draf, percakapan kembali ke agen manusia. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(PERAN_BOLEH_SETUJUI_DRAF);
  if (!isApiUser(auth)) return auth;

  const { id } = await params;
  const conv = await getConversation(id);
  if (!conv?.pendingAiDraft) {
    return NextResponse.json({ ok: false, error: "Tidak ada draf AI yang menunggu persetujuan" }, { status: 404 });
  }
  await clearPendingAiDraft(id);
  return NextResponse.json({ ok: true, conversation: await getConversation(id) });
}
