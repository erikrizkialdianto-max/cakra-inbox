"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  Bot,
  Check,
  Clock3,
  Inbox,
  LayoutGrid,
  LogOut,
  MessageCircle,
  Paperclip,
  Phone,
  QrCode,
  Search,
  Send,
  Settings,
  Sparkles,
  Star,
  TrendingUp,
  Users,
} from "lucide-react";
import { AUTOMATION_RULES, CANNED_RESPONSES, SALES_AREAS } from "@/lib/data";
import { buildTabulasiRows, exportTabulasiCsv, exportTabulasiPdf, exportTabulasiXlsx } from "@/lib/tabulasi-export";
import type { AutomationRule, Conversation, ConvStatus, SourceChannel } from "@/lib/types";

const SOURCE_META: Record<SourceChannel, { label: string; chip: string }> = {
  IG: { label: "Instagram", chip: "bg-pink-100 text-pink-700" },
  FB: { label: "Facebook", chip: "bg-blue-100 text-blue-700" },
  TT: { label: "TikTok", chip: "bg-slate-900 text-white" },
  WEB: { label: "Website", chip: "bg-emerald-100 text-emerald-700" },
  MANUAL: { label: "Manual", chip: "bg-amber-100 text-amber-700" },
};

const STATUS_META: Record<ConvStatus, string> = {
  new: "Baru",
  ai: "AI menjawab",
  "ai-review": "Menunggu persetujuan AI",
  human: "Ditangani agen",
  followup: "Follow-up",
  closed: "Selesai",
};

const FILTERS: Array<{ key: ConvStatus | "all"; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "new", label: "Baru" },
  { key: "ai", label: "AI" },
  { key: "ai-review", label: "Persetujuan AI" },
  { key: "human", label: "Agen" },
  { key: "followup", label: "Follow-up" },
  { key: "closed", label: "Selesai" },
];

function initials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export default function CakraInboxPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [live, setLive] = useState(false);
  const liveRef = useRef(false);

  const loadLive = useCallback(async () => {
    try {
      const res = await fetch("/api/inbox/conversations", { cache: "no-store" });
      if (!res.ok) return;
      const j = (await res.json()) as { conversations?: Conversation[]; automationRules?: AutomationRule[] };
      if (Array.isArray(j.conversations)) {
        liveRef.current = true;
        setLive(true);
        setConversations(j.conversations);
        if (Array.isArray(j.automationRules)) setRules(j.automationRules);
      }
    } catch {
      /* gateway belum terhubung — demo lokal tetap tampil */
    }
  }, []);

  useEffect(() => {
    void loadLive();
    const t = setInterval(() => void loadLive(), 5000);
    return () => clearInterval(t);
  }, [loadLive]);

  // SSE: reload seketika saat ada mutasi dari server (polling di atas tetap
  // sebagai cadangan bila stream terputus).
  useEffect(() => {
    const sumber = new EventSource("/api/inbox/stream");
    sumber.addEventListener("conversations", () => void loadLive());
    sumber.addEventListener("settings", () => void loadLive());
    return () => sumber.close();
  }, [loadLive]);
  const [activeId, setActiveId] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [rules, setRules] = useState<AutomationRule[]>(AUTOMATION_RULES);
  const [rightTab, setRightTab] = useState<"customer" | "automations" | "areas">("customer");
  const [bellOpen, setBellOpen] = useState(false);
  const [mainView, setMainView] = useState<"inbox" | "contacts" | "analytics" | "ai" | "settings">("inbox");
  const [contactQuery, setContactQuery] = useState("");
  const [me, setMe] = useState<{ id: string; name: string; role: string } | null>(null);
  const [teamUsers, setTeamUsers] = useState<Array<{ id: string; name: string; email: string; role: string }>>([]);
  const [mineOnly, setMineOnly] = useState(false);
  const [canned, setCanned] = useState<Array<{ id: string; trigger: string; text: string }>>(
    CANNED_RESPONSES.map((c) => ({ id: c.trigger, ...c })),
  );
  const [salesAreas, setSalesAreas] = useState<Array<{ id: string; area: string; supervisor: string; coverage: string }>>(
    SALES_AREAS.map((s) => ({ id: s.area, ...s })),
  );
  const [tplTrigger, setTplTrigger] = useState("");
  const [tplText, setTplText] = useState("");
  const [areaNama, setAreaNama] = useState("");
  const [areaSupervisor, setAreaSupervisor] = useState("");
  const [areaKota, setAreaKota] = useState("");
  const [noteDraft, setNoteDraft] = useState("");

  useEffect(() => {
    setNoteDraft("");
  }, [activeId]);

  useEffect(() => {
    void (async () => {
      try {
        const [meRes, usersRes, tplRes, areaRes] = await Promise.all([
          fetch("/api/auth/me", { cache: "no-store" }),
          fetch("/api/users", { cache: "no-store" }),
          fetch("/api/inbox/settings/templates", { cache: "no-store" }),
          fetch("/api/inbox/settings/areas", { cache: "no-store" }),
        ]);
        if (meRes.ok) {
          const j = (await meRes.json()) as { user?: { id: string; name: string; role: string } };
          if (j.user) setMe(j.user);
        }
        if (usersRes.ok) {
          const j = (await usersRes.json()) as { users?: typeof teamUsers };
          if (Array.isArray(j.users)) setTeamUsers(j.users);
        }
        if (tplRes.ok) {
          const j = (await tplRes.json()) as { templates?: typeof canned };
          if (Array.isArray(j.templates) && j.templates.length > 0) setCanned(j.templates);
        }
        if (areaRes.ok) {
          const j = (await areaRes.json()) as { areas?: typeof salesAreas };
          if (Array.isArray(j.areas) && j.areas.length > 0) setSalesAreas(j.areas);
        }
      } catch {
        /* abaikan — penugasan/filter tetap berfungsi tanpa data user */
      }
    })();
  }, []);
  const [wa, setWa] = useState<{ state: string; qrDataUrl: string | null; phone: string | null }>({
    state: "offline",
    qrDataUrl: null,
    phone: null,
  });

  const loadWa = useCallback(async () => {
    try {
      const res = await fetch("/api/whatsapp/status", { cache: "no-store" });
      if (res.ok) setWa((await res.json()) as typeof wa);
    } catch {
      /* abaikan */
    }
  }, []);

  const startWa = async () => {
    try {
      const res = await fetch("/api/whatsapp/status", { method: "POST", cache: "no-store" });
      if (res.ok) setWa((await res.json()) as typeof wa);
    } catch {
      /* abaikan */
    }
  };

  useEffect(() => {
    void startWa();
    const t = setInterval(() => void loadWa(), 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadWa]);

  const logoutWa = async () => {
    await fetch("/api/whatsapp/logout", { method: "POST" }).catch(() => null);
    void loadWa();
  };

  const active = conversations.find((c) => c.id === activeId) ?? conversations[0];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filter !== "all" && c.status !== filter) return false;
      if (mineOnly && me && c.assigneeId !== me.id && c.assignee !== me.name) return false;
      if (!q) return true;
      return `${c.customer} ${c.phone} ${c.city} ${c.category}`.toLowerCase().includes(q);
    });
  }, [conversations, filter, query, mineOnly, me]);

  const stats = useMemo(() => {
    const bySource = (["IG", "FB", "TT", "WEB"] as SourceChannel[]).map(
      (s) => [s, conversations.filter((c) => c.source === s).length] as const,
    );
    return {
      total: conversations.length,
      unread: conversations.reduce((a, c) => a + c.unread, 0),
      aiHandled: conversations.filter((c) => c.status === "ai").length,
      followup: conversations.filter((c) => c.status === "followup").length,
      pendingAi: conversations.filter((c) => c.pendingAiDraft).length,
      bySource,
    };
  }, [conversations]);

  /** Item notifikasi lonceng: pesan belum dibaca, draf AI menunggu, follow-up. */
  const notifications = useMemo(() => {
    const items: Array<{ id: string; conversationId: string; title: string; message: string }> = [];
    for (const c of conversations) {
      if (c.unread > 0) {
        items.push({
          id: `${c.id}-unread`,
          conversationId: c.id,
          title: `${c.customer} — ${c.unread} pesan baru`,
          message: c.messages[c.messages.length - 1]?.text ?? "",
        });
      }
      if (c.pendingAiDraft) {
        items.push({
          id: `${c.id}-ai`,
          conversationId: c.id,
          title: `Draf AI ${c.customer} menunggu persetujuan`,
          message: c.pendingAiDraft.text.slice(0, 90),
        });
      }
      if (c.status === "followup") {
        items.push({
          id: `${c.id}-followup`,
          conversationId: c.id,
          title: `Follow-up: ${c.customer}`,
          message: `${c.category} · ${c.city || "kota belum terbaca"} — perlu ditindaklanjuti.`,
        });
      }
    }
    return items;
  }, [conversations]);
  const notificationCount = notifications.length;

  const mutate = (id: string, fn: (c: Conversation) => Conversation) =>
    setConversations((prev) => prev.map((c) => (c.id === id ? fn(c) : c)));

  /** Patch tersimpan di server; optimis hanya bila server menolak (tetap tampil, polling menyelaraskan). */
  const patchConversation = useCallback(
    async (id: string, patch: Partial<Conversation>) => {
      mutate(id, (c) => ({ ...c, ...patch }));
      if (!liveRef.current) return;
      try {
        const res = await fetch(`/api/inbox/conversations/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (!res.ok) void loadLive();
      } catch {
        void loadLive();
      }
    },
    [loadLive],
  );

  const sendingRef = useRef(false);
  const sendMessage = async () => {
    const text = draft.trim();
    if (!text || !active || sendingRef.current) return;
    sendingRef.current = true;
    const convId = active.id;
    const prev = conversations;
    // Optimistic HANYA di mode demo: mode live menunggu catatan server
    // (appendAgentMessage) lalu polling — tanpa ini satu kiriman tercatat
    // tiga kali (optimistic + server + echo soket).
    if (!liveRef.current) {
      mutate(convId, (c) => ({
        ...c,
        status: "human",
        unread: 0,
        messages: [...c.messages, { id: `m${Date.now()}`, role: "agent", text, time: "Sekarang" }],
      }));
    }
    setDraft("");
    if (liveRef.current) {
      try {
        const res = await fetch(`/api/inbox/conversations/${convId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        const j = (await res.json().catch(() => null)) as { delivered?: boolean } | null;
        if (!res.ok || !j?.delivered) {
          setConversations(prev);
          setDraft(text);
        } else {
          void loadLive();
        }
      } catch {
        setConversations(prev);
        setDraft(text);
      }
    }
    sendingRef.current = false;
  };

  const setStatus = (status: ConvStatus) => {
    if (!active) return;
    void patchConversation(active.id, { status, unread: 0 });
  };

  const assignArea = (area: string) => {
    if (!active) return;
    const found = salesAreas.find((s) => s.area === area);
    if (!found) return;
    void patchConversation(active.id, {
      assignee: found.supervisor,
      assigneeId: null,
      labels: [...new Set([...active.labels, "routing-area"])],
    });
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      {/* ── Kolom ikon kiri (ala respond.io) ─────────────────────────────── */}
      <aside className="flex w-16 shrink-0 flex-col items-center gap-1 border-r border-slate-200 bg-white py-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo-cakra-gkn.png"
          alt="PT Cakra Guna Karya Nusa"
          className="mb-3 size-11 rounded-xl object-cover shadow"
        />
        {[
          { icon: Inbox, label: "Inbox", view: "inbox" as const, active: mainView === "inbox" },
          { icon: MessageCircle, label: "Chat", view: "inbox" as const, active: false },
          { icon: Users, label: "Kontak", view: "contacts" as const, active: mainView === "contacts" },
          { icon: BarChart3, label: "Analitik", view: "analytics" as const, active: mainView === "analytics" },
          { icon: Bot, label: "AI Captain", view: "ai" as const, active: mainView === "ai" },
          { icon: Settings, label: "Setting", view: "settings" as const, active: mainView === "settings" },
        ].map(({ icon: Icon, label, view, active: isActive }) => (
          <button
            key={label}
            title={label}
            onClick={() => setMainView(view)}
            className={`relative flex size-11 items-center justify-center rounded-xl transition ${
              isActive ? "bg-brand-600 text-white shadow" : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            <Icon className="size-5" />
            {label === "Inbox" && stats.unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-rose-500 font-mono text-[9px] font-bold text-white">
                {stats.unread}
              </span>
            )}
            {label === "Chat" && wa.state === "connected" && (
              <span className="absolute right-1 top-1 size-2 rounded-full bg-emerald-500" />
            )}
          </button>
        ))}
        <div className="mt-auto flex flex-col items-center gap-3">
          <button
            title="Keluar"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
              window.location.href = "/login";
            }}
            className="flex size-11 items-center justify-center rounded-xl text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
          >
            <LogOut className="size-5" />
          </button>
          <div className="relative">
            <button
              title="Notifikasi"
              onClick={() => setBellOpen((v) => !v)}
              className="relative flex size-11 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100"
            >
              <Bell className="size-5" />
              {notificationCount > 0 && (
                <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-rose-500 px-0.5 font-mono text-[9px] font-bold text-white">
                  {notificationCount > 99 ? "99+" : notificationCount}
                </span>
              )}
            </button>
            {bellOpen && (
              <div className="absolute bottom-0 left-[calc(100%+10px)] z-40 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <p className="px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Notifikasi
                </p>
                {notifications.length === 0 ? (
                  <p className="px-2 py-3 text-sm text-slate-500">Tidak ada pemberitahuan baru.</p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => {
                        setActiveId(n.conversationId);
                        setMainView("inbox");
                        setBellOpen(false);
                      }}
                      className="w-full rounded-lg px-2 py-2 text-left hover:bg-slate-50"
                    >
                      <p className="text-sm font-medium text-slate-800">{n.title}</p>
                      <p className="truncate text-xs text-muted-foreground">{n.message}</p>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          <div className="flex size-9 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">ER</div>
        </div>
      </aside>

      {/* ── Tampilan lain (Analitik / Setting) ───────────────────────────── */}
      {mainView !== "inbox" && (
        <section className="min-w-0 flex-1 overflow-y-auto bg-white px-6 py-6">
          {mainView === "contacts" ? (
            <div className="mx-auto max-w-4xl">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <Users className="size-5 text-brand-600" /> Kontak Prospek
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Satu baris per nomor pelanggan — klik “Buka” untuk membuka percakapannya di Inbox.
              </p>
              <div className="relative mt-4 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={contactQuery}
                  onChange={(e) => setContactQuery(e.target.value)}
                  placeholder="Cari nama, nomor, atau kota…"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-brand-400"
                />
              </div>
              <div className="mt-4 space-y-2">
                {conversations
                  .filter((c) => {
                    const q = contactQuery.trim().toLowerCase();
                    return !q || `${c.customer} ${c.phone} ${c.city}`.toLowerCase().includes(q);
                  })
                  .map((c) => (
                    <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 px-4 py-3">
                      <div className="flex size-10 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-sm font-bold text-white">
                        {initials(c.customer)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{c.customer}</p>
                        <p className="font-mono text-[11px] tabular-nums text-slate-500">
                          {c.phone} · {c.city || "kota belum terbaca"} · {SOURCE_META[c.source].label}
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{c.category}</span>
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700">{STATUS_META[c.status]}</span>
                      <button
                        onClick={() => {
                          setActiveId(c.id);
                          setMainView("inbox");
                        }}
                        className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                      >
                        Buka
                      </button>
                    </div>
                  ))}
                {conversations.length === 0 && (
                  <p className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-400">Belum ada kontak prospek.</p>
                )}
              </div>
            </div>
          ) : mainView === "ai" ? (
            <div className="mx-auto max-w-3xl space-y-4">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <Bot className="size-5 text-brand-600" /> AI Captain — OnPrem
              </h2>
              <p className="text-sm text-slate-500">
                Agen AI menyusun draf balasan dari dokumen OnPrem yang bersitasi. Draf tidak pernah terkirim
                otomatis — agen manusia meninjau lalu menekan Setujui &amp; Kirim di inbox.
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 p-4">
                  <p className="font-mono text-2xl font-bold tabular-nums">{stats.pendingAi}</p>
                  <p className="mt-1 text-xs text-slate-500">Draf AI menunggu persetujuan</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <p className="font-mono text-2xl font-bold tabular-nums">{conversations.reduce((a, c) => a + c.messages.filter((m) => m.role === "ai").length, 0)}</p>
                  <p className="mt-1 text-xs text-slate-500">Balasan AI terkirim</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <p className="font-mono text-2xl font-bold tabular-nums">{conversations.filter((c) => c.status === "followup").length}</p>
                  <p className="mt-1 text-xs text-slate-500">Menunggu tindak lanjut manusia</p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-5 text-sm text-slate-600">
                <p className="font-semibold text-slate-800">Cara kerjanya</p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 leading-relaxed">
                  <li>Pesan pelanggan diterima soket CakraInbox dan diklasifikasikan (Ref, kota, kategori).</li>
                  <li>OnPrem AI menyusun draf dari dokumen syarat/katalog dengan sitasi dan skor relevansi.</li>
                  <li>Agen meninjau draf di inbox lalu menekan Setujui &amp; Kirim, mengeditnya, atau menolaknya.</li>
                </ol>
                <p className="mt-3 text-xs text-slate-400">
                  Aktif/nonaktif agen diatur dari env server `AI_AGENT_ENABLED` — aktivasi membutuhkan restart CakraInbox.
                </p>
              </div>
            </div>
          ) : mainView === "analytics" ? (
            <div className="mx-auto max-w-3xl">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <TrendingUp className="size-5 text-brand-600" /> Analitik Sumber Prospek
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Funnel per sumber (Meta IG/FB, TikTok, Website) dari percakapan yang tercatat di inbox ini.
              </p>
              <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-3 font-semibold">Sumber</th>
                      <th className="px-4 py-3 font-semibold">Percakapan</th>
                      <th className="px-4 py-3 font-semibold">Siap Mitra</th>
                      <th className="px-4 py-3 font-semibold">Follow-up</th>
                      <th className="px-4 py-3 font-semibold">Selesai</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(["IG", "FB", "TT", "WEB", "MANUAL"] as SourceChannel[]).map((s) => {
                      const rows = conversations.filter((c) => c.source === s);
                      return (
                        <tr key={s} className="border-b last:border-0 hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-semibold">{SOURCE_META[s].label}</td>
                          <td className="px-4 py-2.5 font-mono tabular-nums">{rows.length}</td>
                          <td className="px-4 py-2.5 font-mono tabular-nums">{rows.filter((c) => c.intent === "siap_mitra").length}</td>
                          <td className="px-4 py-2.5 font-mono tabular-nums">{rows.filter((c) => c.status === "followup").length}</td>
                          <td className="px-4 py-2.5 font-mono tabular-nums">{rows.filter((c) => c.status === "closed").length}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {me?.role !== "SALES" && (
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-700">Export tabulasi ({conversations.length} pelanggan):</span>
                <button
                  onClick={() => void exportTabulasiXlsx(buildTabulasiRows(conversations))}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Excel (.xlsx)
                </button>
                <button
                  onClick={() => void exportTabulasiPdf(buildTabulasiRows(conversations))}
                  className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  PDF
                </button>
                <button
                  onClick={() => exportTabulasiCsv(buildTabulasiRows(conversations))}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  CSV
                </button>
              </div>
              )}
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-4">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <Settings className="size-5 text-brand-600" /> Setting &amp; Koneksi
              </h2>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="font-semibold">Template balasan ({canned.length})</p>
                <div className="mt-3 space-y-2">
                  {canned.map((c) => (
                    <div key={c.id} className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-brand-700">{c.trigger}</p>
                        <p className="truncate text-sm text-slate-600">{c.text}</p>
                      </div>
                      <button
                        onClick={async () => {
                          const res = await fetch(`/api/inbox/settings/templates/${c.id}`, { method: "DELETE" }).catch(() => null);
                          if (res?.ok) {
                            const j = (await res.json()) as { templates?: typeof canned };
                            if (j.templates) setCanned(j.templates);
                          }
                        }}
                        className="shrink-0 rounded-lg border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        Hapus
                      </button>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input value={tplTrigger} onChange={(e) => setTplTrigger(e.target.value)} placeholder="/trigger" className="h-9 w-36 rounded-lg border border-slate-200 px-2 text-sm outline-none focus:border-brand-400" />
                  <input value={tplText} onChange={(e) => setTplText(e.target.value)} placeholder="Isi balasan…" className="h-9 min-w-52 flex-1 rounded-lg border border-slate-200 px-2 text-sm outline-none focus:border-brand-400" />
                  <button
                    disabled={!tplTrigger.trim() || !tplText.trim()}
                    onClick={async () => {
                      const res = await fetch("/api/inbox/settings/templates", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ trigger: tplTrigger.trim(), text: tplText.trim() }),
                      }).catch(() => null);
                      if (res?.ok) {
                        const j = (await res.json()) as { templates?: typeof canned };
                        if (j.templates) setCanned(j.templates);
                        setTplTrigger("");
                        setTplText("");
                      }
                    }}
                    className="h-9 rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
                  >
                    Tambah template
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="font-semibold">Wilayah sales ({salesAreas.length})</p>
                <div className="mt-3 space-y-2">
                  {salesAreas.map((s) => (
                    <div key={s.id} className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{s.area}</p>
                        <p className="truncate text-xs text-slate-500">{s.supervisor} · {s.coverage}</p>
                      </div>
                      <button
                        onClick={async () => {
                          const res = await fetch(`/api/inbox/settings/areas/${s.id}`, { method: "DELETE" }).catch(() => null);
                          if (res?.ok) {
                            const j = (await res.json()) as { areas?: typeof salesAreas };
                            if (j.areas) setSalesAreas(j.areas);
                          }
                        }}
                        className="shrink-0 rounded-lg border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        Hapus
                      </button>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input value={areaNama} onChange={(e) => setAreaNama(e.target.value)} placeholder="Nama area" className="h-9 w-40 rounded-lg border border-slate-200 px-2 text-sm outline-none focus:border-brand-400" />
                  <input value={areaSupervisor} onChange={(e) => setAreaSupervisor(e.target.value)} placeholder="Supervisor" className="h-9 w-44 rounded-lg border border-slate-200 px-2 text-sm outline-none focus:border-brand-400" />
                  <input value={areaKota} onChange={(e) => setAreaKota(e.target.value)} placeholder="Kota (pisahkan koma)" className="h-9 min-w-44 flex-1 rounded-lg border border-slate-200 px-2 text-sm outline-none focus:border-brand-400" />
                  <button
                    disabled={!areaNama.trim() || !areaSupervisor.trim() || !areaKota.trim()}
                    onClick={async () => {
                      const res = await fetch("/api/inbox/settings/areas", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          area: areaNama.trim(),
                          supervisor: areaSupervisor.trim(),
                          cities: areaKota.split(",").map((c) => c.trim()).filter(Boolean),
                        }),
                      }).catch(() => null);
                      if (res?.ok) {
                        const j = (await res.json()) as { areas?: typeof salesAreas };
                        if (j.areas) setSalesAreas(j.areas);
                        setAreaNama("");
                        setAreaSupervisor("");
                        setAreaKota("");
                      }
                    }}
                    className="h-9 rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
                  >
                    Tambah wilayah
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-5">
                <p className="flex items-center gap-2 font-semibold">
                  <QrCode className="size-4 text-brand-600" /> WhatsApp CakraInbox (soket sendiri)
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Status: <b className="text-brand-700">{wa.state}</b>
                  {wa.phone ? ` · ${wa.phone}` : ""}
                </p>
                {wa.state === "connected" ? (
                  <div className="mt-3">
                    <p className="flex items-center gap-2 text-sm text-emerald-600">
                      <Check className="size-4" /> Terhubung — pesan prospek masuk langsung ke inbox ini.
                    </p>
                    {me?.role === "SUPER_ADMIN" && (
                      <button
                        onClick={logoutWa}
                        className="mt-3 flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                      >
                        <LogOut className="size-3.5" /> Putuskan WhatsApp
                      </button>
                    )}
                  </div>
                ) : wa.qrDataUrl ? (
                  <div className="mt-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={wa.qrDataUrl} alt="QR pairing WhatsApp CakraInbox" className="size-[260px] rounded-xl border bg-white p-2.5" />
                    <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500">
                      Buka WhatsApp di nomor CS CakraInbox → Setelan → Perangkat Tertaut → Tautkan Perangkat →
                      pindai QR ini. QR berganti otomatis bila kedaluwarsa.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3">
                    <p className="text-sm text-slate-500">Menyiapkan koneksi WhatsApp… QR pairing akan muncul di sini.</p>
                    {me?.role === "SUPER_ADMIN" ? (
                      <button
                        onClick={startWa}
                        className="mt-2 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                      >
                        Mulai pairing WhatsApp
                      </button>
                    ) : (
                      <p className="mt-1 text-xs text-slate-400">Pairing WhatsApp hanya oleh Super Admin.</p>
                    )}
                  </div>
                )}
              </div>
              <div className="rounded-xl border border-slate-200 p-5 text-sm text-slate-500">
                <p className="font-semibold text-slate-800">Gateway</p>
                <p className="mt-1">
                  Soket utama: <b>Baileys CakraInbox sendiri</b>. Jembatan WaPulse (webhook + kirim) tetap aktif sebagai
                  jalur cadangan bila soket ini belum terhubung.
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {mainView === "inbox" && (
        <>
      {/* ── Kolom daftar percakapan ──────────────────────────────────────── */}
      <section className={`flex w-[340px] shrink-0 flex-col border-r border-slate-200 bg-white max-md:w-full ${activeId ? "max-md:hidden" : ""}`}>
        <header className="border-b border-slate-100 px-4 pb-3 pt-4">
          <div className="flex items-center justify-between">
            <h1 className="text-base font-bold">
              Inbox <span className="font-normal text-slate-400">· PT Cakra Guna Karya Nusa</span>
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Prospek WhatsApp (termasuk dari iklan Meta/TikTok) dalam satu inbox.{" "}
            <span className={live ? "font-semibold text-emerald-600" : "font-semibold text-amber-600"}>
              {live ? "● Server CakraInbox terhubung" : "● Menghubungkan ke server…"}
            </span>
          </p>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, kota, atau kategori…"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-brand-400 focus:bg-white"
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  filter === f.key ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {f.label}
              </button>
            ))}
            <button
              onClick={() => setMineOnly((v) => !v)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                mineOnly ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
              title={me ? `Hanya tugas ${me.name}` : "Hanya tugas saya"}
            >
              Chat saya
            </button>
          </div>
        </header>

        <div className="grid grid-cols-3 gap-2 border-b border-slate-100 px-4 py-3 text-center">
          <div>
            <p className="font-mono text-lg font-bold tabular-nums">{stats.total}</p>
            <p className="text-[11px] text-slate-500">Percakapan</p>
          </div>
          <div>
            <p className="font-mono text-lg font-bold tabular-nums text-brand-600">{stats.pendingAi}</p>
            <p className="text-[11px] text-slate-500">Menunggu persetujuan AI</p>
          </div>
          <div>
            <p className="font-mono text-lg font-bold tabular-nums text-amber-600">{stats.followup}</p>
            <p className="text-[11px] text-slate-500">Follow-up</p>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {filtered.length === 0 && (
            <p className="px-4 py-10 text-center text-sm text-slate-400">Tidak ada percakapan yang cocok.</p>
          )}
          {filtered.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setActiveId(c.id);
                if (c.unread > 0) void patchConversation(c.id, { unread: 0 });
              }}
              className={`flex w-full gap-3 border-b border-slate-100 px-4 py-3 text-left transition hover:bg-slate-50 ${
                c.id === activeId ? "bg-brand-50" : ""
              }`}
            >
              <div className="relative shrink-0">
                <div className="flex size-10 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-sm font-bold text-white">
                  {initials(c.customer)}
                </div>
                {c.unread > 0 && (
                  <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-rose-500 font-mono text-[9px] font-bold text-white">
                    {c.unread}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold">{c.customer}</p>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">{c.lastAt}</span>
                </div>
                <p className="truncate text-xs text-slate-500">
                  {c.messages[c.messages.length - 1]?.text ?? "—"}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${SOURCE_META[c.source].chip}`}>
                    {SOURCE_META[c.source].label}
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">{c.category}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">{STATUS_META[c.status]}</span>
                </div>
              </div>
            </button>
          ))}
        </div>

        <footer className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400">
          Sumber: {stats.bySource.map(([s, n]) => `${SOURCE_META[s].label} ${n}`).join(" · ")}
        </footer>
      </section>

      {/* ── Pane chat ─────────────────────────────────────────────────────── */}
      <section className={`flex min-w-0 flex-1 flex-col bg-slate-50 ${activeId ? "" : "max-md:hidden"}`}>
        {active ? (
          <>
            <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveId("")}
                  className="hidden h-8 items-center rounded-lg border border-slate-200 px-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 max-md:flex"
                  aria-label="Kembali ke daftar percakapan"
                >
                  ← Daftar
                </button>
                <div>
                <p className="text-sm font-bold">{active.customer}</p>
                <p className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-slate-500">
                  <Phone className="size-3" /> {active.phone} · {active.city}
                </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={active.status}
                  onChange={(e) => setStatus(e.target.value as ConvStatus)}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs outline-none focus:border-brand-400"
                  aria-label="Status percakapan"
                >
                  {(Object.keys(STATUS_META) as ConvStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_META[s]}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => setStatus("closed")}
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  <Check className="size-3.5" /> Selesai
                </button>
              </div>
            </header>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-5">
              {active.messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === "customer" ? "justify-start" : "justify-end"}`}>
                  <div
                    className={`max-w-[70%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                      m.role === "customer"
                        ? "rounded-bl-md bg-white"
                        : m.role === "ai"
                          ? "rounded-br-md bg-brand-600 text-white"
                          : m.role === "system"
                            ? "bg-amber-50 text-amber-800"
                            : "rounded-br-md bg-emerald-600 text-white"
                    }`}
                  >
                    {m.role === "ai" && (
                      <span className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide opacity-80">
                        <Bot className="size-3" /> Captain AI (OnPrem)
                      </span>
                    )}
                    {m.mediaUrl && m.mediaType === "image" && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.mediaUrl} alt={m.mediaName || "Gambar"} className="mb-1.5 max-h-64 w-auto rounded-lg" />
                    )}
                    {m.mediaUrl && m.mediaType === "audio" && (
                      <audio controls src={m.mediaUrl} className="mb-1.5 w-56" />
                    )}
                    {m.mediaUrl && m.mediaType === "document" && (
                      <a
                        href={m.mediaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mb-1.5 flex items-center gap-1.5 font-semibold underline"
                      >
                        {m.mediaName || "Dokumen"}
                      </a>
                    )}
                    <p>{m.text}</p>
                    <p className={`mt-1 flex items-center justify-end gap-2 font-mono text-[10px] tabular-nums ${m.role === "customer" || m.role === "system" ? "text-slate-400" : "text-white/70"}`}>
                      {m.role === "agent" || m.role === "ai" ? (
                        m.deliveryStatus === "gagal" ? (
                          <>
                            <span className="font-semibold text-rose-200">Gagal terkirim</span>
                            <button
                              onClick={async () => {
                                await fetch(`/api/inbox/conversations/${active.id}/messages/${m.id}/retry`, { method: "POST" }).catch(() => null);
                                void loadLive();
                              }}
                              className="rounded bg-white/20 px-1.5 py-0.5 font-sans font-semibold text-white hover:bg-white/30"
                            >
                              Kirim ulang
                            </button>
                          </>
                        ) : m.deliveryStatus === "mengirim" ? (
                          <span>Mengirim…</span>
                        ) : (
                          <span>Terkirim</span>
                        )
                      ) : null}
                      <span>{m.time}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {active.pendingAiDraft && (
              <div className="border-t border-brand-200 bg-brand-50 px-5 py-3">
                <p className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-brand-800">
                  <Bot className="size-3.5" /> Draf AI menunggu persetujuan — belum terkirim
                  <span className="font-mono font-normal tabular-nums text-brand-500">
                    · {active.pendingAiDraft.citations} sitasi · skor {active.pendingAiDraft.confidence.toFixed(2)}
                  </span>
                  {active.pendingAiDraft.fallback && (
                    <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      FALLBACK AMAN — LLM gagal, bukan jawaban dari dokumen
                    </span>
                  )}
                </p>
                <p className="mb-2 whitespace-pre-wrap rounded-lg border border-brand-200 bg-white px-3 py-2 text-sm text-slate-700">
                  {active.pendingAiDraft.text}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={async () => {
                      const res = await fetch(`/api/inbox/conversations/${active.id}/ai-approve`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ text: draft.trim() || active.pendingAiDraft?.text }),
                      }).catch(() => null);
                      if (res?.ok) {
                        setDraft("");
                        void loadLive();
                      }
                    }}
                    className="flex h-8 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    <Check className="size-3.5" /> Setujui &amp; Kirim
                  </button>
                  <button
                    onClick={async () => {
                      await fetch(`/api/inbox/conversations/${active.id}/ai-reject`, { method: "POST" }).catch(() => null);
                      void loadLive();
                    }}
                    className="h-8 rounded-lg border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    Tolak draf
                  </button>
                  <span className="flex items-center text-[11px] text-brand-600">
                    Isi kotak balasan untuk mengedit draf sebelum menyetujui.
                  </span>
                </div>
              </div>
            )}

            <div className="border-t border-slate-200 bg-white px-5 py-3">
              <div className="mb-2 flex flex-wrap gap-1.5">
                {canned.map((c) => (
                  <button
                    key={c.trigger}
                    onClick={() => setDraft(c.text)}
                    className="rounded-full bg-brand-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-brand-700 hover:bg-brand-100"
                  >
                    {c.trigger}
                  </button>
                ))}
                <span className="flex items-center gap-1 text-[11px] text-slate-400">
                  <Sparkles className="size-3" /> Captain menyusun draf dari dokumen OnPrem
                </span>
              </div>
              <div className="flex items-end gap-2">
                <input
                  id="lampiran-berkas"
                  type="file"
                  accept="image/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                  className="hidden"
                  onChange={async (e) => {
                    const berkas = e.target.files?.[0];
                    e.target.value = "";
                    if (!berkas || !active) return;
                    if (berkas.size > 10 * 1024 * 1024) return;
                    const form = new FormData();
                    form.append("file", berkas);
                    form.append("caption", draft.trim());
                    const res = await fetch(`/api/inbox/conversations/${active.id}/media`, {
                      method: "POST",
                      body: form,
                    }).catch(() => null);
                    if (res?.ok) setDraft("");
                    void loadLive();
                  }}
                />
                <label
                  htmlFor="lampiran-berkas"
                  title="Lampirkan berkas (maks 10 MB)"
                  className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50"
                >
                  <Paperclip className="size-4" />
                </label>
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  rows={2}
                  placeholder="Balas sebagai agen… (Enter untuk kirim)"
                  className="min-h-10 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:bg-white"
                />
                <button
                  onClick={sendMessage}
                  disabled={!draft.trim()}
                  className="flex size-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow transition hover:bg-brand-700 disabled:opacity-40"
                  aria-label="Kirim"
                >
                  <Send className="size-4" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <p className="px-6 py-16 text-center text-sm text-slate-400">Pilih percakapan untuk mulai.</p>
        )}
      </section>

      {/* ── Panel kanan: customer / automasi / area ──────────────────────── */}
      <aside className="hidden w-[320px] shrink-0 flex-col border-l border-slate-200 bg-white xl:flex">
        <div className="flex border-b border-slate-100">
          {(
            [
              ["customer", "Customer"],
              ["automations", "Automasi"],
              ["areas", "Wilayah"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setRightTab(key)}
              className={`flex-1 border-b-2 px-2 py-2.5 text-xs font-semibold transition ${
                rightTab === key ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {rightTab === "customer" && active && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex size-12 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 font-bold text-white">
                  {initials(active.customer)}
                </div>
                <div>
                  <p className="font-bold">{active.customer}</p>
                  <p className="font-mono text-[11px] tabular-nums text-slate-500">
                    {active.phone} · {active.city}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Label</p>
                <div className="flex flex-wrap gap-1.5">
                  {active.labels.map((l) => (
                    <span key={l} className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700">
                      {l}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 text-sm">
                <p className="flex justify-between">
                  <span className="text-slate-500">Sumber</span>
                  <b>{SOURCE_META[active.source].label}</b>
                </p>
                <p className="flex justify-between">
                  <span className="text-slate-500">Kategori</span>
                  <b>{active.category}</b>
                </p>
                <p className="flex justify-between">
                  <span className="text-slate-500">Intent</span>
                  <b>{active.intent.replaceAll("_", " ")}</b>
                </p>
                <p className="flex justify-between gap-2 text-right">
                  <span className="shrink-0 text-slate-500">Penanggung jawab</span>
                  <b className="text-brand-700">{active.assignee}</b>
                </p>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Tugaskan ke</p>
                <select
                  value={active.assigneeId ?? ""}
                  onChange={(e) => {
                    const userId = e.target.value;
                    const found = teamUsers.find((u) => u.id === userId);
                    void patchConversation(active.id, {
                      assigneeId: userId || null,
                      assignee: found ? found.name : "Belum ditugaskan",
                    });
                  }}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-brand-400"
                  aria-label="Tugaskan percakapan"
                >
                  <option value="">Belum ditugaskan</option>
                  {teamUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role.replaceAll("_", " ")})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Mode AI percakapan ini</p>
                <select
                  value={active.aiMode ?? "draf"}
                  onChange={(e) => void patchConversation(active.id, { aiMode: e.target.value as "mati" | "draf" | "otomatis" })}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-brand-400"
                  aria-label="Mode AI percakapan"
                >
                  <option value="mati">Mati — AI tidak membuat draf</option>
                  <option value="draf">Draf — menunggu persetujuan agen</option>
                  <option value="otomatis">Otomatis — terkirim bila yakin &amp; bukan handover</option>
                </select>
                <p className="mt-1 text-[11px] text-slate-400">
                  Komplain, pembayaran, siap daftar, dan minta petugas selalu diserahkan ke manusia.
                </p>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Catatan internal ({active.notes?.length ?? 0})
                </p>
                <div className="space-y-2">
                  {(active.notes ?? []).map((n) => (
                    <div key={n.id} className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-slate-700">
                      <p className="whitespace-pre-wrap">{n.text}</p>
                      <p className="mt-1 font-mono text-[10px] tabular-nums text-slate-400">
                        {n.authorName} · {new Date(n.createdAt).toLocaleString("id-ID")}
                      </p>
                    </div>
                  ))}
                  {!(active.notes?.length) && <p className="text-xs text-slate-400">Belum ada catatan internal.</p>}
                </div>
                <textarea
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  rows={2}
                  placeholder="Tulis catatan untuk tim (tidak terkirim ke pelanggan)…"
                  className="mt-2 w-full resize-none rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm outline-none focus:border-brand-400"
                />
                <button
                  disabled={!noteDraft.trim()}
                  onClick={async () => {
                    const res = await fetch(`/api/inbox/conversations/${active.id}/notes`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ text: noteDraft.trim() }),
                    }).catch(() => null);
                    if (res?.ok) {
                      setNoteDraft("");
                      void loadLive();
                    }
                  }}
                  className="mt-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
                >
                  Tambah catatan
                </button>
              </div>

              <div>
                <p className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <Star className="size-3.5" /> Kepuasan (CSAT)
                </p>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((v) => (
                    <button
                      key={v}
                      onClick={() => void patchConversation(active.id, { csat: v as 1 | 2 | 3 | 4 | 5 })}
                      className={`flex size-8 items-center justify-center rounded-lg border text-sm transition ${
                        active.csat === v
                          ? "border-brand-600 bg-brand-600 text-white"
                          : "border-slate-200 text-slate-500 hover:border-brand-300 hover:text-brand-600"
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-500">
                <p className="mb-1 flex items-center gap-1 font-semibold text-slate-600">
                  <Clock3 className="size-3.5" /> Konteks pipeline
                </p>
                Tahap 1 Sumber Prospek → Tahap 2 Koneksi &amp; Tunnel → <b className="text-brand-700">Tahap 3 Chatwoot Lokal</b> → Tahap 4
                Sales Area &amp; Follow-up.
              </div>
            </div>
          )}

          {rightTab === "automations" && (
            <div className="space-y-2">
              <p className="text-xs text-slate-500">
                Aturan otomatis Tahap 3 flowchart — nyala/mati per aturan, tanpa perlu deploy ulang.
              </p>
              {rules.map((r) => (
                <div key={r.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold">{r.name}</p>
                    <button
                      onClick={async () => {
                        const next = !r.enabled;
                        setRules((prev) => prev.map((x) => (x.id === r.id ? { ...x, enabled: next } : x)));
                        if (!liveRef.current) return;
                        try {
                          const res = await fetch("/api/inbox/settings/automations", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ id: r.id, enabled: next }),
                          });
                          if (!res.ok) void loadLive();
                        } catch {
                          void loadLive();
                        }
                      }}
                      className={`relative h-5 w-9 shrink-0 rounded-full transition ${r.enabled ? "bg-brand-600" : "bg-slate-300"}`}
                      aria-label={`Aturan ${r.name}`}
                    >
                      <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${r.enabled ? "left-[18px]" : "left-0.5"}`} />
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    <b className="text-slate-600">Ketika:</b> {r.triggerLabel}
                  </p>
                  <p className="text-xs text-slate-500">
                    <b className="text-slate-600">Maka:</b> {r.action}
                  </p>
                </div>
              ))}
            </div>
          )}

          {rightTab === "areas" && (
            <div className="space-y-2">
              <p className="text-xs text-slate-500">Routing otomatis sales area — klik area untuk menugaskan percakapan aktif.</p>
              {salesAreas.map((s) => (
                <button
                  key={s.area}
                  onClick={() => assignArea(s.area)}
                  className="w-full rounded-xl border border-slate-200 p-3 text-left transition hover:border-brand-300 hover:bg-brand-50"
                >
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    <LayoutGrid className="size-3.5 text-brand-600" /> {s.area}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">{s.supervisor}</p>
                  <p className="text-[11px] text-slate-400">{s.coverage}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
        </>
      )}
    </div>
  );
}
