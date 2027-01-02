import { NextResponse } from "next/server";
import { z } from "zod";
import { isApiUser, requireApiUser, requireRole } from "@/lib/auth/guard";
import { PERAN_BOLEH_KELOLA_SETTING } from "@/lib/auth/roles";
import { createSalesArea, listSalesAreas } from "@/lib/store";

export const dynamic = "force-dynamic";

const schema = z.object({
  area: z.string().trim().min(1).max(80),
  supervisor: z.string().trim().min(1).max(160),
  cities: z.array(z.string().trim().min(1).max(60)).min(1).max(30),
});

export async function GET() {
  const auth = await requireApiUser();
  if (!isApiUser(auth)) return auth;
  return NextResponse.json({ areas: await listSalesAreas() });
}

export async function POST(req: Request) {
  const auth = await requireRole(PERAN_BOLEH_KELOLA_SETTING);
  if (!isApiUser(auth)) return auth;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "area, supervisor, dan daftar kota wajib diisi" }, { status: 400 });
  }
  try {
    const areas = await createSalesArea(parsed.data);
    return NextResponse.json({ ok: true, areas });
  } catch {
    return NextResponse.json({ ok: false, error: "Nama area sudah dipakai" }, { status: 409 });
  }
}
