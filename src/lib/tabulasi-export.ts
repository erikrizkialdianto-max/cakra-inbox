import type { Conversation } from "./types";

/** Baris tabulasi per pelanggan untuk ekspor Excel/PDF/CSV. */
export interface TabulasiExportRow {
  pengirim: string;
  nomor: string;
  kategori: string;
  sumber: string;
  status: string;
  jumlahPesan: number;
  jumlahDariPelanggan: number;
  pesanTerakhir: string;
  ringkasan: string;
}

const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Bangun baris tabulasi dari percakapan (satu baris per pelanggan). */
export function buildTabulasiRows(conversations: Conversation[]): TabulasiExportRow[] {
  return conversations.map((c) => {
    const fromCustomer = c.messages.filter((m) => m.role === "customer");
    const lastCustomer = fromCustomer[fromCustomer.length - 1];
    const summary =
      lastCustomer?.text ||
      c.messages[c.messages.length - 1]?.text ||
      "\u2014";
    return {
      pengirim: c.customer || c.phone,
      nomor: c.phone,
      kategori: c.category,
      sumber: c.source,
      status: c.status,
      jumlahPesan: c.messages.length,
      jumlahDariPelanggan: fromCustomer.length,
      pesanTerakhir: c.lastAt,
      ringkasan: summary.slice(0, 300),
    };
  });
}

const HEADERS = [
  "Pengirim",
  "Nomor",
  "Kategori",
  "Sumber",
  "Status",
  "Jumlah Pesan",
  "Dari Pelanggan",
  "Pesan Terakhir",
  "Ringkasan",
] as const;

function csvEscape(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** Unduh helper browser: simpan blob dengan nama berkas. */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Export CSV (UTF-8 BOM agar terbuka benar di Excel Indonesia). */
export function exportTabulasiCsv(rows: TabulasiExportRow[]): void {
  const lines = [
    HEADERS.join(","),
    ...rows.map((r) =>
      [
        r.pengirim,
        r.nomor,
        r.kategori,
        r.sumber,
        r.status,
        r.jumlahPesan,
        r.jumlahDariPelanggan,
        r.pesanTerakhir,
        r.ringkasan,
      ]
        .map(csvEscape)
        .join(","),
    ),
  ];
  const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  downloadBlob(blob, "tabulasi-cakrainbox.csv");
}

/** Export Excel (.xlsx) satu sheet "Tabulasi" dengan lebar kolom diatur. */
export async function exportTabulasiXlsx(rows: TabulasiExportRow[]): Promise<void> {
  const XLSX = await import("xlsx");
  const data = rows.map((r) => ({
    Pengirim: r.pengirim,
    Nomor: r.nomor,
    Kategori: r.kategori,
    Sumber: r.sumber,
    Status: r.status,
    "Jumlah Pesan": r.jumlahPesan,
    "Dari Pelanggan": r.jumlahDariPelanggan,
    "Pesan Terakhir": r.pesanTerakhir,
    Ringkasan: r.ringkasan,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws["!cols"] = [
    { wch: 24 }, // Pengirim
    { wch: 16 }, // Nomor
    { wch: 14 }, // Kategori
    { wch: 10 }, // Sumber
    { wch: 14 }, // Status
    { wch: 13 }, // Jumlah Pesan
    { wch: 15 }, // Dari Pelanggan
    { wch: 16 }, // Pesan Terakhir
    { wch: 60 }, // Ringkasan
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Tabulasi");
  XLSX.writeFile(wb, "tabulasi-cakrainbox.xlsx");
}

/** Export PDF tabel sungguhan (A4, header berulang, zebra rows). */
export async function exportTabulasiPdf(rows: TabulasiExportRow[]): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentW = pageW - margin * 2;
  let y = 14;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("Tabulasi CakraInbox", margin, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(
    `Diekspor: ${fmtDate(new Date().toISOString())}  |  ${rows.length} pelanggan`,
    margin,
    y,
  );
  y += 4;
  doc.setDrawColor(26, 79, 224);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageW - margin, y);
  y += 8;

  const cols = [
    { title: "Pengirim", w: 44 },
    { title: "Kategori", w: 24 },
    { title: "Jml", w: 10, align: "center" as const },
    { title: "Sumber", w: 16 },
    { title: "Status", w: 24 },
    { title: "Isi / Ringkasan Terakhir", w: contentW - 44 - 24 - 10 - 16 - 24 },
  ];
  const headerH = 8;
  const drawHeader = () => {
    doc.setFillColor(26, 79, 224);
    doc.setTextColor(255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    let x = margin;
    for (const c of cols) {
      doc.rect(x, y, c.w, headerH, "F");
      const tx = c.align === "center" ? x + c.w / 2 : x + 2;
      doc.text(c.title, tx, y + 5.4, c.align === "center" ? { align: "center" } : undefined);
      x += c.w;
    }
    doc.setTextColor(0);
    doc.setFont("helvetica", "normal");
    y += headerH;
  };
  drawHeader();

  rows.forEach((r, idx) => {
    const senderLines = [
      ...doc.splitTextToSize(r.pengirim, cols[0].w - 4),
      ...doc.splitTextToSize(r.nomor, cols[0].w - 4),
    ];
    const bodyLines = doc.splitTextToSize(r.ringkasan, cols[5].w - 4);
    const lineH = 4.2;
    const rowH = Math.max(senderLines.length, bodyLines.length, 1) * lineH + 3;
    if (y + rowH > pageH - margin) {
      doc.addPage();
      y = margin;
      drawHeader();
    }
    if (idx % 2 === 1) {
      doc.setFillColor(239, 246, 255);
      doc.rect(margin, y, contentW, rowH, "F");
    }
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    let bx = margin;
    for (const c of cols) {
      doc.line(bx, y, bx, y + rowH);
      bx += c.w;
    }
    doc.line(margin + contentW, y, margin + contentW, y + rowH);
    doc.line(margin, y + rowH, margin + contentW, y + rowH);

    doc.setFontSize(9.5);
    let ty = y + 4.4;
    doc.setFont("helvetica", "bold");
    senderLines.forEach((line, li) => {
      if (li > 0) doc.setFont("helvetica", "normal");
      doc.text(String(line), margin + 2, ty);
      ty += lineH;
    });
    doc.setFont("helvetica", "normal");
    doc.text(r.kategori, margin + cols[0].w + 2, y + 4.4);
    doc.text(String(r.jumlahPesan), margin + cols[0].w + cols[1].w + cols[2].w / 2, y + 4.4, {
      align: "center",
    });
    doc.text(r.sumber, margin + cols[0].w + cols[1].w + cols[2].w + 2, y + 4.4);
    doc.text(r.status, margin + cols[0].w + cols[1].w + cols[2].w + cols[3].w + 2, y + 4.4);
    let by = y + 4.4;
    for (const line of bodyLines) {
      doc.text(String(line), margin + cols[0].w + cols[1].w + cols[2].w + cols[3].w + cols[4].w + 2, by);
      by += lineH;
    }
    y += rowH;
  });

  downloadBlob(doc.output("blob"), "tabulasi-cakrainbox.pdf");
}
