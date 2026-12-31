/**
 * Bus event in-process untuk SSE (satu proses lokal Next.js).
 * Publisher = mutasi store; subscriber = stream /api/inbox/stream.
 * Event hanya berisi jenisnya — klien selalu me-reload data dari API,
 * jadi tidak ada state yang hidup hanya di stream.
 */
export type InboxEvent = "conversations" | "settings";

type Listener = (event: InboxEvent) => void;

const g = globalThis as unknown as { __cakraBus?: Set<Listener> };

function bus(): Set<Listener> {
  g.__cakraBus ??= new Set<Listener>();
  return g.__cakraBus;
}

export function publishInboxEvent(event: InboxEvent): void {
  for (const listener of [...bus()]) {
    try {
      listener(event);
    } catch {
      bus().delete(listener);
    }
  }
}

export function subscribeInboxEvents(listener: Listener): () => void {
  const set = bus();
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}
