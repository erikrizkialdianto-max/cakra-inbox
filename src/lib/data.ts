import type { AutomationRule, Conversation, SalesArea } from "./types";

/** Data contoh awal — digantikan stream WaPulse/WhatsApp saat gateway terhubung. */
export const INITIAL_CONVERSATIONS: Conversation[] = [
  {
    id: "c1",
    customer: "Budi Santoso",
    phone: "6281234567890",
    city: "Malang",
    source: "IG",
    category: "Daftar Agen",
    status: "new",
    intent: "baru",
    assignee: "Belum ditugaskan",
    labels: ["agen-baru", "ref-ig"],
    unread: 2,
    lastAt: "09.42",
    messages: [
      { id: "m1", role: "customer", text: "Halo Cakra GKN, info daftar agen / stok produk ON Bold & Cakra Royal area Malang (Ref: IG)", time: "09.40" },
      { id: "m2", role: "customer", text: "Syarat jadi agen apa saja ya?", time: "09.42" },
    ],
  },
  {
    id: "c2",
    customer: "Sari Wulandari",
    phone: "6281345678901",
    city: "Surabaya",
    source: "TT",
    category: "Info Produk",
    status: "ai",
    intent: "tanya_produk",
    assignee: "Captain AI (OnPrem)",
    labels: ["ref-tt"],
    unread: 0,
    lastAt: "09.18",
    messages: [
      { id: "m1", role: "customer", text: "Halo, stok ON Bold area Surabaya ready? (Ref: TT)", time: "09.10" },
      { id: "m2", role: "ai", text: "Halo Kak Sari, stok ON Bold tersedia di distribution center Surabaya. Boleh saya bantu info kontak distributor terdekat?", time: "09.11" },
      { id: "m3", role: "customer", text: "Boleh, sekalian harga grosirnya berapa?", time: "09.18" },
    ],
  },
  {
    id: "c3",
    customer: "Agus Wijaya",
    phone: "6281456789012",
    city: "Kediri",
    source: "FB",
    category: "SKM",
    status: "human",
    intent: "siap_mitra",
    assignee: "Bapak Hartono (Sales Kediri)",
    labels: ["skm", "ref-fb"],
    unread: 1,
    lastAt: "08.57",
    messages: [
      { id: "m1", role: "customer", text: "Siang, saya mau daftar kemitraan SKM area Kediri. Berkas sudah saya siapkan.", time: "08.50" },
      { id: "m2", role: "agent", text: "Selamat siang Pak Agus, berkasnya bisa diunggah di sini atau diantar ke cabang Kediri. Saya kirim checklist-nya ya.", time: "08.57" },
    ],
  },
  {
    id: "c4",
    customer: "Toko Berkah Jaya",
    phone: "6281567890123",
    city: "Blitar",
    source: "WEB",
    category: "Grosir",
    status: "followup",
    intent: "followup",
    assignee: "Ibu Ratna (Sales Blitar)",
    labels: ["grosir", "followup-24j"],
    unread: 0,
    lastAt: "Kemarin",
    messages: [
      { id: "m1", role: "customer", text: "Pengajuan grosir kami belum ada kabar sejak kemarin.", time: "Kemarin" },
      { id: "m2", role: "system", text: "Follow-up otomatis terkirim (belum ada berkas > 24 jam).", time: "Kemarin" },
    ],
  },
];

export const AUTOMATION_RULES: AutomationRule[] = [
  { id: "r1", name: "Label sumber dari pesan pre-filled", triggerLabel: "Pesan mengandung Ref: IG/FB/TT/Web", action: "Beri label ref-* + catat kota asal", enabled: true },
  { id: "r2", name: "Kategori kemitraan otomatis", triggerLabel: "Kata kunci daftar agen / SKT / SKM / SPM / LTLN", action: "Label kategori + kirim syarat kemitraan (OnPrem AI)", enabled: true },
  { id: "r3", name: "Routing sales area", triggerLabel: "Kota terbaca dari pesan pertama", action: "Tugaskan ke Sales Supervisor area tersebut", enabled: true },
  { id: "r4", name: "Cross-sell varian lain", triggerLabel: "Prospek menanyakan satu varian produk", action: "Tawarkan 1–2 varian lain yang relevan", enabled: false },
  { id: "r5", name: "Follow-up berkas > 24 jam", triggerLabel: "Status followup tanpa berkas masuk 24 jam", action: "Kirim reminder syarat + update varian baru", enabled: true },
];

export const SALES_AREAS: SalesArea[] = [
  { area: "Malang Raya", supervisor: "Bapak Dedi (Sales Malang)", coverage: "Malang, Batu, Kepanjen" },
  { area: "Surabaya", supervisor: "Ibu Wulan (Sales Surabaya)", coverage: "Surabaya, Sidoarjo, Gresik" },
  { area: "Kediri–Blitar", supervisor: "Bapak Hartono / Ibu Ratna", coverage: "Kediri, Blitar, Tulungagung" },
  { area: "Kalimantan", supervisor: "Bapak Andi (Koordinator Cabang)", coverage: "Pontianak, Banjarmasin, Balikpapan" },
];

export const CANNED_RESPONSES = [
  { trigger: "/syarat-agen", text: "Syarat kemitraan agen: KTP, KK, foto lokasi usaha, dan komitmen pengambilan awal sesuai area. Detail lengkap saya kirim via dokumen berikut." },
  { trigger: "/katalog", text: "Katalog produk kami: ON Bold, Cakra Royal, Tali Roso, Potenza, Ina Bold. Sebutkan varian yang diminati, saya carikan stok terdekat." },
  { trigger: "/cabang", text: "Cabang/distributor terdekat dari kota Anda: saya cekkan sekarang — boleh sebutkan kecamatan?" },
];
