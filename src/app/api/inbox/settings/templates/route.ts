import { NextResponse } from "next/server";
import { z } from "zod";
import { isApiUser, requireApiUser, requireRole } from "@/lib/auth/guard";
import { PERAN_BOLEH_KELOLA_SETTING } from "@/lib/auth/roles";
import { createCannedResponse, listCannedResponses } from "@/lib/store";

export const dynamic = "force-dynamic";

const schema = z.object({
  trigger: z.string().trim().min(1).max(60),
  text: z.string().trim().min(1).max(2000),
});

export async function GET() {
  const auth = await requireApiUser();
  if (!isApiUser(auth)) return auth;
  return NextResponse.json({ templates: await listCannedResponses() });
}

export async function POST(req: Request) {
  const auth = await requireRole(PERAN_BOLEH_KELOLA_SETTING);
  if (!isApiUser(auth)) return auth;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "trigger dan text wajib diisi" }, { status: 400 });
  }
  try {
    const templates = await createCannedResponse(parsed.data.trigger, parsed.data.text);
    return NextResponse.json({ ok: true, templates });
  } catch {
    return NextResponse.json({ ok: false, error: "Trigger sudah dipakai template lain" }, { status: 409 });
  }
}
