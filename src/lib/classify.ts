import type { Category, Intent, SourceChannel } from "./types";

export interface Classified {
  source: SourceChannel;
  city: string;
  category: Category;
  intent: Intent;
  labels: string[];
}

const SOURCE_RE = /\(?\bref[:\s]*(ig|fb|tt|web)\b/i;
const CITY_RE = /area\s+([A-Za-z ]{3,30}?)(?:\(|,|\.|$)/i;
const PRODUCT_RE = /(skt|skm|spm|l t l n|ltln|on bold|cakra royal|tali roso|potenza|ina bold)/i;

const CATEGORY_RULES: Array<{ re: RegExp; category: Category; label: string }> = [
  { re: /daftar agen|jadi agen|kemitraan/i, category: "Daftar Agen", label: "agen-baru" },
  { re: /\bskt\b/i, category: "SKT", label: "skt" },
  { re: /\bskm\b/i, category: "SKM", label: "skm" },
  { re: /\bspm\b/i, category: "SPM", label: "spm" },
  { re: /l ?t ?l ?n/i, category: "LTLN", label: "ltln" },
  { re: /grosir|distributor/i, category: "Grosir", label: "grosir" },
];

/**
 * Klasifikasi pesan prospek pertama: sumber Ref (IG/FB/TT/Web), kota,
 * kategori kebutuhan, intent, dan label awal — inti Tahap 3 flowchart.
 */
export function classifyIncoming(text: string): Classified {
  const srcMatch = text.match(SOURCE_RE);
  const source: SourceChannel = srcMatch
    ? ({ ig: "IG", fb: "FB", tt: "TT", web: "WEB" } as Record<string, SourceChannel>)[
        srcMatch[1].toLowerCase()
      ]
    : "MANUAL";

  const cityMatch = text.match(CITY_RE);
  const city = cityMatch ? cityMatch[1].trim().replace(/\s+/g, " ") : "";

  let category: Category = PRODUCT_RE.test(text) ? "Info Produk" : "Lainnya";
  const labels: string[] = [];
  if (source !== "MANUAL") labels.push(`ref-${source.toLowerCase()}`);
  for (const rule of CATEGORY_RULES) {
    if (rule.re.test(text)) {
      category = rule.category;
      if (!labels.includes(rule.label)) labels.push(rule.label);
      break;
    }
  }
  if (city) labels.push("routing-area");

  const intent: Intent =
    category === "Daftar Agen" || category === "SKM" || category === "SKT" || category === "SPM"
      ? "siap_mitra"
      : category === "Info Produk"
        ? "tanya_produk"
        : "baru";

  return { source, city, category, intent, labels };
}
