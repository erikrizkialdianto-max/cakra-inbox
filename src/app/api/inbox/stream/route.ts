import { isApiUser, requireApiUser } from "@/lib/auth/guard";
import { subscribeInboxEvents } from "@/lib/event-bus";

export const dynamic = "force-dynamic";

/**
 * SSE: beri tahu klien ada perubahan (percakapan/setting) agar me-reload
 * dari API. Heartbeat komentar tiap 25 dtk menjaga koneksi tetap hidup.
 */
export async function GET(req: Request) {
  const auth = await requireApiUser();
  if (!isApiUser(auth)) return auth;

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream({
    start(controller) {
      const send = (teks: string) => {
        try {
          controller.enqueue(encoder.encode(teks));
        } catch {
          /* klien sudah putus */
        }
      };
      send("event: ready\ndata: {}\n\n");
      unsubscribe = subscribeInboxEvents((event) => {
        send(`event: ${event}\ndata: {}\n\n`);
      });
      heartbeat = setInterval(() => send(": ping\n\n"), 25_000);
      req.signal.addEventListener("abort", () => {
        unsubscribe?.();
        if (heartbeat) clearInterval(heartbeat);
        try {
          controller.close();
        } catch {
          /* sudah tertutup */
        }
      });
    },
    cancel() {
      unsubscribe?.();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
