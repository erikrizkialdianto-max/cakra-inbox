import { NextResponse } from "next/server";
import { z } from "zod";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";
import { addConversationNote } from "@/lib/store";

export const dynamic = "force-dynamic";

const schema = z.object({ text: z.string().trim().min(1).max(2000) });

/** POST catatan internal pada satu percakapan (penulis = user login). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (!isApiUser(auth)) return auth;
  const { id } = await params;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "text wajib diisi (maks 2000)" }, { status: 400 });
  }
  const updated = await addConversationNote(id, { id: auth.id, name: auth.name }, parsed.data.text);
  if (!updated) {
    return NextResponse.json({ ok: false, error: "Percakapan tidak ditemukan" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, conversation: updated });
}
