import { NextResponse } from "next/server";
import { z } from "zod";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";
import { listAutomationRules, setAutomationRuleEnabled } from "@/lib/store";

export const dynamic = "force-dynamic";

const schema = z.object({ id: z.string().min(1), enabled: z.boolean() });

/** GET aturan automasi tersimpan di server. */
export async function GET() {
  const auth = await requireApiUser();
  if (!isApiUser(auth)) return auth;
  return NextResponse.json({ rules: await listAutomationRules() });
}

/** PATCH nyala/mati satu aturan — persisten di server. */
export async function PATCH(req: Request) {
  const auth = await requireApiUser();
  if (!isApiUser(auth)) return auth;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "id dan enabled wajib" }, { status: 400 });
  }
  return NextResponse.json({ ok: true, rules: await setAutomationRuleEnabled(parsed.data.id, parsed.data.enabled) });
}
