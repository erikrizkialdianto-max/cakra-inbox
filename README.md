# CakraInbox — Unified Inbox WhatsApp PT Cakra Guna Karya Nusa

Sistem manajemen pesan masuk berbasis web untuk tim CS/sales PT Cakra Guna
Karya Nusa (Singosari, Malang): satu inbox untuk percakapan prospek agen/grosir
dengan klasifikasi otomatis, penugasan tim, dan draf balasan AI dari **OnPrem
AI** yang **selalu menunggu persetujuan manusia sebelum terkirim**.

Dijalankan **lokal** (Next.js + Prisma + PostgreSQL portabel + soket WhatsApp
Baileys sendiri). Tidak ada data yang dikirim ke layanan cloud pihak ketiga:
AI-nya OnPrem, datanya di PostgreSQL lokal.

## Fitur utama

- **Manajemen percakapan terpusat** — inbox tiga kolom (daftar, chat, panel
  pelanggan) yang responsif: di HP hanya satu kolom tampil bergantian.
- **Soket WhatsApp sendiri (Baileys)** — pairing QR dari halaman Setting;
  pesan personal masuk langsung menjadi percakapan. Jembatan opsional ke
  WaPulse (`INBOX_BRIDGE_URL`) meneruskan pesan personal + medianya bila
  WaPulse yang menerima lebih dulu, dan dipakai sebagai fallback kirim.
- **Klasifikasi otomatis** dari pesan pertama: sumber `Ref:` (IG/FB/TT/Web),
  kota, kategori produk, intent (`baru`, `siap_mitra`, `tanya_produk`,
  **`komplain`**), dan label awal.
- **Routing area otomatis** — kota terbaca dipetakan ke supervisor wilayah
  (dikelola dari Setting); percakapan tanpa balasan >24 jam otomatis
  berstatus *follow-up*.
- **Penugasan & role tim** — `SUPER_ADMIN`, `SUPERVISOR`, `CS`, `SALES`;
  penugasan per user, filter **“Chat saya”**, status percakapan, label, dan
  penilaian CSAT — semuanya tersimpan di server (tidak tertimpa polling).
- **Catatan internal** per percakapan (tidak pernah terkirim ke pelanggan).
- **Media** — gambar, dokumen, dan voice note masuk dan keluar (maks 10 MB)
  dengan status kirim jujur: `mengirim → terkirim / gagal`, gagal bisa
  **kirim ulang**.
- **Draf AI OnPrem dengan persetujuan manusia** — AI menyusun draf bersitasi
  (status *Menunggu persetujuan AI*); agen menekan **Setujui & Kirim**, mengedit,
  atau menolak. Mode per percakapan: `mati | draf | otomatis` (default **draf**;
  otomatis berhenti untuk kasus handover termasuk komplain). Bila LLM gagal,
  draf berupa pesan aman yang ditandai **fallback** di UI — bukan teks chunk.
  Pesan berintent **komplain tidak dibuatkan draf sama sekali**.
- **Real-time SSE** — dashboard reload seketika saat ada pesan/mutasi baru
  (polling 5 detik tetap sebagai cadangan).
- **Kontak, Analitik, AI Captain, Setting** — direktori kontak dari data
  percakapan asli, funnel per sumber, statistik AI, template balasan dan
  wilayah sales yang bisa dikelola dari Setting (tersimpan di server).
- **Ekspor tabulasi** per pelanggan ke **Excel (.xlsx)**, **PDF**, dan **CSV**.

## Arsitektur singkat

```
WhatsApp (Baileys) ──soket sendiri──┐
WaPulse (opsional) ──jembatan HMAC──┤
                                    ▼
                         CakraInbox (Next.js :3100)
                          ├─ PostgreSQL (Prisma) ── percakapan, user, setting
                          ├─ OnPrem AI (:8788) ──── draf AI bersitasi (mode llm)
                          └─ data/media/ ────────── berkas lampiran lokal
```

## Prasyarat

- Node.js 20+
- PostgreSQL 15+ (lokal/portabel; database khusus, lihat di bawah)
- Opsional: OnPrem AI (`onprem-ai`) untuk draf AI, WaPulse untuk jembatan
  pesan personal + fallback kirim.

## Mulai (lokal)

```bash
git clone https://github.com/erikrizkialdianto-max/cakra-inbox.git
cd cakra-inbox
npm install
cp .env.example .env.local   # isi semua variabel di bawah; jangan commit .env.local
```

Buat database khusus (nama bebas, contoh `cakra_inbox`), lalu sesuaikan
`DATABASE_URL` di `.env.local`:

```bash
npx prisma migrate deploy    # terapkan migrasi yang sudah ada
npm run build
npm run start -- -p 3100     # produksi lokal
# atau pengembangan: npm run dev -- -p 3100
```

Buka `http://127.0.0.1:3100`, login dengan Super Admin pertama, lalu di
**Setting** pindai QR WhatsApp nomor CS untuk menghubungkan soket.

Super Admin pertama dibuat dari env `LOCAL_LOGIN_*` lewat
`scripts/seed-super-admin.ts`; user tim lain dibuat dengan
`scripts/buat-user.ts <email> <nama> <SUPER_ADMIN|SUPERVISOR|CS|SALES>`
(password dari env `USER_PASSWORD`, minimal 12 karakter).

### Variabel lingkungan (`.env.local`)

| Variabel | Guna |
|---|---|
| `DATABASE_URL` | Koneksi PostgreSQL khusus CakraInbox (wajib) |
| `LOCAL_LOGIN_EMAIL/PASSWORD/NAME` | Super Admin pertama (password min. 12 char) |
| `SESSION_SECRET` | Secret sesi (min. 32 karakter) |
| `GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI`, `SUPER_ADMIN_EMAIL` | Login Google opsional (cadangan) |
| `INBOX_BRIDGE_SECRET` | Secret bersama jembatan WaPulse (min. 32 char) |
| `WAPULSE_API_URL` | URL WaPulse untuk fallback kirim (default `http://127.0.0.1:3000`) |
| `AI_AGENT_ENABLED` | `1` untuk mengaktifkan agen AI |
| `ONPREM_API_URL` | Basis URL OnPrem AI (default `http://127.0.0.1:8788`) |
| `ONPREM_AGENT_EMAIL/PASSWORD` | Kredensial agen AI di OnPrem — **tanpa default di kode**; pakai akun role public |
| `CAKRA_INBOX_DATA_DIR` | Override folder data runtime (default `<proyek>/data`) |
| `APP_COMMIT_SHA` | Diisi CI/CD untuk `/api/health` |

Tidak ada kredensial bawaan di kode: agen AI dan login gagal tertutup
(*fail-closed*) bila env tidak diisi.

## Pengujian & kualitas

```bash
npm test          # vitest (unit)
npm run lint      # ESLint
npx tsc --noEmit  # type-check
npm run build
```

Skrip bantu verifikasi manual di `scripts/`: `uji-status-pesan.ts`,
`uji-automasi.ts`, `uji-mode-ai.ts`, `uji-komplain.ts`,
`import-json-ke-postgres.ts` (impor sekali dari store JSON lama bila perlu).

`GET /api/health` melaporkan status database, soket WhatsApp, dan versi.

## Struktur proyek

```
src/app/(dashboard)/   halaman inbox/kontak/analitik/AI/Setting (satu workspace)
src/app/api/           route handler: auth, inbox, whatsapp, settings, stream SSE
src/lib/               store (Prisma), classify, ai-agent, whatsapp (Baileys), media, event-bus
prisma/                skema + migrasi PostgreSQL
scripts/               seed user, impor data lama, dan skrip uji manual
data/                  runtime lokal (ter-ignore git): kredensial Baileys + media
```

## Keamanan

- `.env.local`, `data/` (kredensial Baileys + media), dan build artefak
  ter-ignore git — secret dan data percakapan tidak pernah masuk repo.
- Semua API internal wajib sesi login; webhook jembatan WaPulse bertanda
  tangan HMAC dan idempoten per `externalId`.
- Balasan AI **tidak pernah terkirim tanpa persetujuan agen** pada mode draf
  (default). Kasus handover (komplain, pembayaran, siap mendaftar, minta
  bicara petugas) menghentikan pengiriman otomatis.
