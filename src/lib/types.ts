export type SourceChannel = "IG" | "FB" | "TT" | "WEB" | "MANUAL";
export type Category = "Daftar Agen" | "Grosir" | "SKT" | "SKM" | "SPM" | "LTLN" | "Info Produk" | "Lainnya";
export type ConvStatus = "new" | "ai" | "ai-review" | "human" | "followup" | "closed";
export type AiMode = "mati" | "draf" | "otomatis";
export type Intent = "baru" | "siap_mitra" | "tanya_produk" | "followup" | "closed" | "komplain";

export type DeliveryStatus = "masuk" | "mengirim" | "terkirim" | "gagal";

export interface Message {
  id: string;
  role: "customer" | "agent" | "ai" | "system";
  text: string;
  /** Status kirim untuk pesan keluar; pesan masuk = "masuk". */
  deliveryStatus?: DeliveryStatus;
  /** Media lampiran (gambar/dokumen/audio), bila ada. */
  mediaType?: "image" | "document" | "audio";
  mediaUrl?: string;
  mediaName?: string;
  /** Jam tampil (lama, dipertahankan untuk kompatibilitas). */
  time: string;
  /** Timestamp ISO asli pesan — dasar follow-up & laporan per periode. */
  at?: string;
}

export interface ConversationNote {
  id: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  customer: string;
  phone: string;
  /** Kota/daerah terbaca dari pesan pre-filled, mis. "Malang". */
  city: string;
  source: SourceChannel;
  category: Category;
  status: ConvStatus;
  intent: Intent;
  assignee: string;
  /** ID user tertugas (Fase 2); null/kosong = nama bebas dari routing area. */
  assigneeId?: string | null;
  /** Mode AI percakapan ini: mati | draf (default) | otomatis. */
  aiMode?: AiMode;
  notes?: ConversationNote[];
  labels: string[];
  unread: number;
  lastAt: string;
  messages: Message[];
  /** Draf balasan AI yang menunggu persetujuan manusia sebelum dikirim. */
  pendingAiDraft?: {
    text: string;
    citations: number;
    confidence: number;
    createdAt: string;
    /** true bila teks ini pesan aman karena LLM gagal (bukan dari dokumen). */
    fallback?: boolean;
  };
  csat?: 1 | 2 | 3 | 4 | 5;
}

export interface AutomationRule {
  id: string;
  name: string;
  triggerLabel: string;
  action: string;
  enabled: boolean;
}

export interface SalesArea {
  area: string;
  supervisor: string;
  coverage: string;
}
