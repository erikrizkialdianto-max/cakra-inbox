import { NextResponse } from "next/server";
import { z } from "zod";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";
import { updateConversation } from "@/lib/store";

export const dynamic = "force-dynamic";

const schema = z
  .object({
    status: z.enum(["new", "ai", "ai-review", "human", "followup", "closed"]).optional(),
    assignee: z.string().trim().min(1).max(160).optional(),
    assigneeId: z.string().trim().min(1).max(64).nullable().optional(),
    aiMode: z.enum(["mati", "draf", "otomatis"]).optional(),
    labels: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    csat: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
    unread: z.number().int().min(0).max(9999).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "patch kosong" });

/** PATCH status/penugasan/label/CSAT/unread — tersimpan di server, bukan browser. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (!isApiUser(auth)) return auth;
  const { id } = await params;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Patch tidak valid" }, { status: 400 });
  }
  const updated = await updateConversation(id, parsed.data);
  if (!updated) {
    return NextResponse.json({ ok: false, error: "Percakapan tidak ditemukan" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, conversation: updated });
}
