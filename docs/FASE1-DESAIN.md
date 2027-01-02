# Fase 1 — Analisis dan Desain CakraInbox

Status: **DRAFT menunggu persetujuan pemilik.** Belum ada kode yang ditulis
untuk fase ini. Keputusan yang diasumsikan di dokumen ini tertulis di
"Keputusan & asumsi" — koreksi di sana mengubah isi dokumen.

## 1. Tujuan dan ruang lingkup

**Tujuan.** Satu inbox web untuk tim CS/sales PT Cakra Guna Karya Nusa
mengelola percakapan prospek agen/grosir dari WhatsApp secara terstruktur:
klasifikasi otomatis, penugasan, tindak lanjut, dan draf balasan AI yang
selalu menunggu persetujuan manusia sebelum terkirim.

**Masuk ruang lingkup (target bertahap):**

1. Kanal WhatsApp (Baileys soket sendiri; jembatan WaPulse opsional).
2. Klasifikasi pesan pertama: sumber `Ref:` (IG/FB/TT/Web), kota/kategori,
   intent (`baru`, `siap_mitra`, `tanya_produk`, `followup`, `closed`,
   `komplain`).
3. Inbox operasional: status, penugasan per user, label, CSAT, catatan
   internal, filter “Chat saya”.
4. Media masuk/keluar (gambar/dokumen/audio, maks 10 MB) dengan status
   kirim jujur (`mengirim → terkirim/gagal`, kirim ulang).
5. Automasi nyata: routing area dari kota terbaca; follow-up >24 jam.
6. Draf AI OnPrem (mode per percakapan `mati | draf | otomatis`, default
   `draf`); komplain tidak pernah dibuatkan draf.
7. Fondasi produksi lokal: health check, logging JSON, watchdog + autostart.

**Di luar ruang lingkup fase ini (roadmap blueprint, bukan ditolak):**
webhook Meta FB/IG & TikTok Ads + atribusi iklan, Contact/Key merging
lintas kanal, Lifecycle CRM, ekstraksi order + tombol penawaran PDF,
copilot cloud Gemini/OpenRouter, Docker Compose, backup terjadwal,
Playwright E2E.

## 2. Arsitektur

```
WhatsApp ──Baileys soket sendiri──┐
WaPulse (opsional) ──webhook HMAC─┤
                                  ▼
                     CakraInbox (Next.js, :3100)
                     ├─ Prisma → PostgreSQL lokal (service postgresql-cakra)
                     ├─ SSE /api/inbox/stream + polling cadangan
                     ├─ data/media/ (berkas lokal)
                     └─ OnPrem AI (:8788) ── draf AI bersitasi, ACL tier
```

Prinsip: satu proses lokal per layanan; tidak ada ketergantungan wajib ke
WaPulse (jembatan hanya penguat/fallback). Redis/object-storage/Sentry
**tidak dipakai** karena belum dibutuhkan pada skala pilot satu mesin —
SSE in-process dan filesystem lokal cukup; keputusan ditinjau ulang bila
multi-instance.

## 3. Skema database (saat ini, diverifikasi dari schema.prisma)

| Model | Isi pokok | Catatan |
|---|---|---|
| `User` | email, name, passwordHash scrypt, role, isActive | role: SUPER_ADMIN/SUPERVISOR/CS/SALES |
| `Session` | tokenHash SHA-256, expiresAt (8 jam) | sesi login lokal |
| `WhatsAppAccount` | label, phone, status, pairedAt | satu baris per label |
| `AuditLog` | userId, event, outcome | login/session saja saat ini |
| `Conversation` | phone unik, customer, city, source, category, status, intent, assignee(+assigneeId), aiMode, labels, unread, lastAt, pendingAiDraft JSON, csat | inti inbox |
| `Message` | externalId unik, role, deliveryStatus, mediaType/Url/Name, at | idempotensi per externalId |
| `SeenEvent` | externalId PK | dedup webhook/soket |
| `ConversationNote` | author, text, createdAt | catatan internal |
| `AutomationRuleSetting` | nama, trigger, aksi, enabled | aturan r1–r5 |
| `CannedResponse` | trigger, text | template balasan (Setting) |
| `SalesAreaSetting` | area, supervisor, coverage, cities[] | routing (Setting) |

**Belum ada** (blueprint, tahap lanjutan): `Workspace`, `ChannelAccount`,
`Contact`, `ChannelIdentity`, `AdAttribution`, enum Lifecycle/Channel.
Migrasi ke sana hanya bila kanal Meta/TikTok benar-benar dikerjakan —
tidak dilakukan sebagai big-bang.

## 4. Daftar endpoint (saat ini)

| Kelompok | Endpoint | Akses |
|---|---|---|
| Kesehatan | `GET /api/health` | publik (200 db+WA; detail commit dari env `APP_COMMIT_SHA`) |
| Auth | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | login lokal; me butuh sesi |
| User | `GET /api/users` | wajib sesi (daftar penugasan) |
| Percakapan | `GET /api/inbox/conversations`, `PATCH /api/inbox/conversations/[id]` | wajib sesi; patch status/penugasan/label/CSAT/unread/aiMode (Zod) |
| Pesan | `POST .../[id]/messages`, `POST .../[id]/media`, `POST .../[id]/messages/[messageId]/retry` | wajib sesi; media maks 10 MB |
| Catatan | `POST .../[id]/notes` | wajib sesi |
| AI | `POST .../[id]/ai-approve`, `POST .../[id]/ai-reject` | wajib sesi; approve mengirim via soket |
| WhatsApp | `GET/POST /api/whatsapp/status`, `POST /api/whatsapp/logout` | wajib sesi |
| Webhook | `POST /api/inbox/events` | HMAC `INBOX_BRIDGE_SECRET` (dari WaPulse) |
| Realtime | `GET /api/inbox/stream` | wajib sesi; SSE |
| Setting | `GET/PATCH /api/inbox/settings/automations`, `GET/POST/DELETE templates`, `GET/POST/DELETE areas` | wajib sesi |
| Media | `GET /api/inbox/media/[kunci]/[berkas]` | wajib sesi; path disterilkan |

## 5. Matriks hak akses

**Kondisi kode saat ini:** semua endpoint internal hanya memeriksa "sudah
login" — belum ada pembedaan aksi per role di server. Ini celah desain
yang harus ditutup di Fase 3 (bukan sekarang).

**Target desain (usulan untuk disetujui):**

| Aksi | SUPER_ADMIN | SUPERVISOR | CS | SALES |
|---|---|---|---|---|
| Login & kerjakan inbox (kirim, status, catatan) | ✓ | ✓ | ✓ | ✓ |
| Setujui/tolak draf AI | ✓ | ✓ | ✓ | — |
| Tugaskan percakapan ke siapa pun | ✓ | ✓ | diri sendiri | diri sendiri |
| Kelola template/wilayah/aturan automasi | ✓ | ✓ | — | — |
| Kelola user & role, pairing WA | ✓ | — | — | — |
| Ekspor tabulasi | ✓ | ✓ | ✓ | — |

Catatan: SALES tidak menyetujui draf AI pada usulan ini — bila tim ingin
sales membalas sendiri, baris itu diubah sebelum Fase 3 dimulai.

## 6. Struktur folder (saat ini)

```
src/app/(dashboard)/   workspace satu halaman: inbox/kontak/analitik/AI/setting
src/app/api/           route handler per kelompok di atas
src/lib/               store.prisma, classify, ai-agent, whatsapp, media, event-bus, auth/
prisma/                schema + migrations
scripts/               seed/import/buat-user + skrip uji manual
tests/                 vitest (auth, password, klasifikasi)
data/                  runtime ter-ignore: baileys-auth/, media/
```

Routing, service, dan repository sudah terpisah kasar (route handler →
`lib/store`/`lib/auth` → Prisma repository). Pemisahan penuh
(service per domain) adalah target refactor bertahap, bukan prasyarat.

## 7. Keputusan & asumsi (butuh jawaban pemilik)

1. **Baseline** — diasumsikan: arsitektur saat ini disahkan sebagai
   baseline Fase 1; blueprint v3.0 menjadi roadmap bertahap per modul.
2. **Lingkungan** — diasumsikan: satu server lokal Singosari jangka
   panjang; Docker hanya bila mesin mendukung dan disetujui pemilik.
   Domain publik + HTTPS menyusul di Fase 5 bila dibutuhkan.
3. **AI** — **disetujui pemilik dengan amandemen:** fakta tetap OnPrem,
   sedangkan perumusan balasan dikerjakan Gemini/OpenRouter (pola chatbot
   WaPulse) sebagai fase copilot hybrid tersendiri — sesudah intent
   komplain (#20) selesai. Hanya 2–3 potongan fakta hasil `/ask` yang
   dikirim ke cloud; kunci API hanya di env server; sitasi tetap dari
   metadata OnPrem. Sampai fase itu dikerjakan, draf memakai LLM lokal
   OnPrem seperti sekarang.
4. **Belum diketahui** (tidak menghalangi Fase 1, wajib sebelum Fase 5):
   spesifikasi server target, domain, jumlah pengguna CS, anggaran.

## 8. Kriteria selesai Fase 1

Dokumen ini disetujui pemilik (termasuk koreksi atas asumsi no. 1–4), baru
pekerjaan Fase 2 berikutnya disusun sebagai rencana terpisah. Tidak ada
kode yang ditulis sebelum persetujuan itu.
