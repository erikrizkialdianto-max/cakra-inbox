import fs from "node:fs";
import { NextResponse } from "next/server";
import { isApiUser, requireApiUser } from "@/lib/auth/guard";
import { extDariNama, mimeDariExt, pathMedia } from "@/lib/media";

export const dynamic = "force-dynamic";

/** Sajikan berkas media percakapan (wajib login; path disterilkan di lib/media). */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ kunci: string; berkas: string }> },
) {
  const auth = await requireApiUser();
  if (!isApiUser(auth)) return auth;
  const { kunci, berkas } = await params;
  const target = pathMedia(decodeURIComponent(kunci), decodeURIComponent(berkas));
  if (!target || !fs.existsSync(target)) {
    return NextResponse.json({ ok: false, error: "Berkas tidak ditemukan" }, { status: 404 });
  }
  const buffer = fs.readFileSync(target);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": mimeDariExt(extDariNama(berkas)),
      "Cache-Control": "private, max-age=300",
    },
  });
}
