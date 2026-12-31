import type { AutomationRule, SalesArea } from "./types";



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
