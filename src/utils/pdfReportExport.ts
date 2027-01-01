import { jsPDF } from 'jspdf';
import type { KavlingSummary, MonthlyReportRow, PaymentReceipt } from '../types/kavling';
import {
  formatMonthKeyLabel,
  formatRupiah,
  formatShortDate,
  getMaxInstallmentColumns,
} from './kavlingMath';
import {
  buildSelectedDashboardBlocks,
  type DashboardExportPayload,
  type DashboardExportSectionKey,
} from './dashboardExport';

const PAGE_W = 297; // A4 Landscape width (mm)
const PAGE_H = 210; // A4 Landscape height (mm)
const MARGIN_X = 12;
const MARGIN_TOP = 14;
const MARGIN_BOTTOM = 12;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

const COLOR_DARK: [number, number, number] = [20, 20, 22];
const COLOR_MUTED: [number, number, number] = [107, 102, 97];
const COLOR_STONE_HEADER: [number, number, number] = [245, 239, 234];
const COLOR_STONE_ALT: [number, number, number] = [250, 247, 244];
const COLOR_BORDER: [number, number, number] = [232, 225, 218];
const COLOR_MINT: [number, number, number] = [201, 242, 222];

function getExportTimestamp(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function drawDocumentHeader(doc: jsPDF, title: string, subtitle: string, pageLabel?: string): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...COLOR_DARK);
  doc.text(title, MARGIN_X, MARGIN_TOP);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLOR_MUTED);
  doc.text(subtitle, MARGIN_X, MARGIN_TOP + 5.2);

  doc.setFontSize(7.8);
  const rightMeta = pageLabel
    ? `Yayasan Raudhotul Jannatul Makwa · Dicetak ${getExportTimestamp()} · ${pageLabel}`
    : `Yayasan Raudhotul Jannatul Makwa · Dicetak ${getExportTimestamp()}`;
  doc.text(rightMeta, PAGE_W - MARGIN_X, MARGIN_TOP, { align: 'right' });

  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.35);
  doc.line(MARGIN_X, MARGIN_TOP + 8, PAGE_W - MARGIN_X, MARGIN_TOP + 8);

  return MARGIN_TOP + 12;
}

function drawFooter(doc: jsPDF, pageNumber: number, totalPages: number): void {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLOR_MUTED);
  doc.text('Kavling-RMD — Laporan Otomatis', MARGIN_X, PAGE_H - 5.5);
  doc.text(`Halaman ${pageNumber} dari ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 5.5, {
    align: 'right',
  });
}

function applyFootersToAllPages(doc: jsPDF): void {
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    drawFooter(doc, i, totalPages);
  }
}

function truncateText(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 1))}…`;
}

/**
 * Exports Laporan Keuangan Bulanan as a crisp A4 Landscape PDF table.
 */
export function exportMonthlyReportPdf(rows: MonthlyReportRow[]): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const cols = [
    { label: 'Periode', w: CONTENT_W * 0.26, align: 'left' as const },
    { label: 'Trx', w: CONTENT_W * 0.1, align: 'right' as const },
    { label: 'Penerimaan DP', w: CONTENT_W * 0.21, align: 'right' as const },
    { label: 'Penerimaan Angsuran', w: CONTENT_W * 0.21, align: 'right' as const },
    { label: 'Total Penerimaan', w: CONTENT_W * 0.22, align: 'right' as const },
  ];

  const ordered = [...rows].reverse();
  const totals = ordered.reduce(
    (acc, r) => {
      acc.trx += r.transactionCount;
      acc.dp += r.dpTotal;
      acc.inst += r.installmentTotal;
      acc.grand += r.grandTotal;
      return acc;
    },
    { trx: 0, dp: 0, inst: 0, grand: 0 },
  );

  const rowH = 7.4;
  let y = drawDocumentHeader(
    doc,
    'Laporan Keuangan Bulanan — Kavling-RMD',
    `${ordered.length} periode tercatat · Total Penerimaan ${formatRupiah(totals.grand)}`,
  );

  const drawTableHeader = (topY: number): number => {
    doc.setFillColor(...COLOR_STONE_HEADER);
    doc.rect(MARGIN_X, topY, CONTENT_W, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...COLOR_DARK);
    let x = MARGIN_X;
    for (const c of cols) {
      const tx = c.align === 'right' ? x + c.w - 3 : x + 3;
      doc.text(c.label, tx, topY + 5.2, { align: c.align });
      x += c.w;
    }
    return topY + 8;
  };

  y = drawTableHeader(y);

  ordered.forEach((row, idx) => {
    if (y + rowH > PAGE_H - MARGIN_BOTTOM - 10) {
      doc.addPage();
      y = drawDocumentHeader(
        doc,
        'Laporan Keuangan Bulanan — Kavling-RMD',
        'Lanjutan laporan keuangan bulanan',
      );
      y = drawTableHeader(y);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(...COLOR_STONE_ALT);
      doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
    }
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.2);
    doc.line(MARGIN_X, y + rowH, PAGE_W - MARGIN_X, y + rowH);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...COLOR_DARK);

    const cells = [
      row.fullLabel,
      String(row.transactionCount),
      row.dpTotal > 0 ? formatRupiah(row.dpTotal) : '—',
      formatRupiah(row.installmentTotal),
      formatRupiah(row.grandTotal),
    ];

    let x = MARGIN_X;
    cells.forEach((val, ci) => {
      const c = cols[ci];
      doc.setFont('helvetica', ci === 0 || ci === 4 ? 'bold' : 'normal');
      const tx = c.align === 'right' ? x + c.w - 3 : x + 3;
      doc.text(val, tx, y + 4.9, { align: c.align });
      x += c.w;
    });

    y += rowH;
  });

  // Grand total row
  doc.setFillColor(...COLOR_MINT);
  doc.rect(MARGIN_X, y, CONTENT_W, 8.4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_DARK);
  const totalCells = [
    'TOTAL',
    String(totals.trx),
    formatRupiah(totals.dp),
    formatRupiah(totals.inst),
    formatRupiah(totals.grand),
  ];
  let txCursor = MARGIN_X;
  totalCells.forEach((val, ci) => {
    const c = cols[ci];
    const tx = c.align === 'right' ? txCursor + c.w - 3 : txCursor + 3;
    doc.text(val, tx, y + 5.6, { align: c.align });
    txCursor += c.w;
  });

  applyFootersToAllPages(doc);
  doc.save('Laporan_Keuangan_Bulanan_Kavling_RMD.pdf');
}

/**
 * Exports Data Kavling vertical matrix as an A4 Landscape PDF, cleanly paginating owner columns.
 */
export function exportVerticalKavlingPdf(summaries: KavlingSummary[]): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const maxInstallments = getMaxInstallmentColumns(summaries, 12);
  const chunks: KavlingSummary[][] = [];
  const chunkSize = 7;

  if (summaries.length === 0) {
    chunks.push([]);
  } else {
    for (let i = 0; i < summaries.length; i += chunkSize) {
      chunks.push(summaries.slice(i, i + chunkSize));
    }
  }

  const labelColW = 24;
  const grandTotalPaid = summaries.reduce((sum, s) => sum + s.totalPaid, 0);

  chunks.forEach((group, groupIdx) => {
    if (groupIdx > 0) doc.addPage();
    const colCount = Math.max(1, group.length);
    const colW = (CONTENT_W - labelColW) / colCount;

    const firstNo = group[0]?.kavling.kavlingNumber ?? 0;
    const lastNo = group[group.length - 1]?.kavling.kavlingNumber ?? 0;
    const subtitle =
      group.length > 0
        ? `Sheet Vertikal · Kavling No. ${firstNo}–${lastNo} (${summaries.length} unit) · Total Terbayar ${formatRupiah(grandTotalPaid)}`
        : 'Tidak ada data kavling untuk ditampilkan';

    let y = drawDocumentHeader(
      doc,
      'Data Kavling & Detil Cicilan — Kavling-RMD',
      subtitle,
      chunks.length > 1 ? `Bagian ${groupIdx + 1}/${chunks.length}` : undefined,
    );

    if (group.length === 0) {
      applyFootersToAllPages(doc);
      doc.save('Sheet_Cicilan_Kavling_RMD_Vertical.pdf');
      return;
    }

    // Header Row (Kavling No + Owner Name)
    const headerH = 12;
    doc.setFillColor(...COLOR_STONE_HEADER);
    doc.rect(MARGIN_X, y, CONTENT_W, headerH, 'F');
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.25);
    doc.rect(MARGIN_X, y, CONTENT_W, headerH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...COLOR_MUTED);
    doc.text('TAHAP', MARGIN_X + 2.5, y + 7.2);

    group.forEach((s, ci) => {
      const cx = MARGIN_X + labelColW + ci * colW;
      doc.setDrawColor(...COLOR_BORDER);
      doc.line(cx, y, cx, y + headerH);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...COLOR_DARK);
      doc.text(`NO. ${s.kavling.kavlingNumber}`, cx + 2, y + 4.3);
      doc.setFontSize(6.6);
      doc.text(truncateText(s.kavling.ownerName, 18), cx + 2, y + 8.6);
    });
    y += headerH;

    const totalDataRows = 1 + maxInstallments; // DP + Ke-1..N
    const availableH = PAGE_H - MARGIN_BOTTOM - y - 16; // reserve 16mm for TOTAL/Sisa/Harga footer
    const rowH = Math.max(4.4, Math.min(6.2, availableH / Math.max(1, totalDataRows)));

    const renderPaymentRow = (label: string, rowIdx: number, getCell: (s: KavlingSummary) => PaymentReceipt | undefined) => {
      if (y + rowH > PAGE_H - MARGIN_BOTTOM - 14) {
        doc.addPage();
        y = drawDocumentHeader(
          doc,
          'Data Kavling & Detil Cicilan — Kavling-RMD',
          `Lanjutan Kavling No. ${firstNo}–${lastNo}`,
        );
      }

      if (rowIdx % 2 === 1) {
        doc.setFillColor(...COLOR_STONE_ALT);
        doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
      }
      doc.setDrawColor(...COLOR_BORDER);
      doc.setLineWidth(0.15);
      doc.line(MARGIN_X, y + rowH, PAGE_W - MARGIN_X, y + rowH);

      doc.setFont('helvetica', rowIdx === 0 ? 'bold' : 'normal');
      doc.setFontSize(6.7);
      doc.setTextColor(...COLOR_DARK);
      doc.text(label, MARGIN_X + 2.5, y + rowH * 0.66);

      group.forEach((s, ci) => {
        const cx = MARGIN_X + labelColW + ci * colW;
        doc.line(cx, y, cx, y + rowH);
        const pay = getCell(s);
        if (pay) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.6);
          doc.setTextColor(...COLOR_DARK);
          doc.text(formatRupiah(pay.amount), cx + 2, y + rowH * 0.66);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(5.4);
          doc.setTextColor(...COLOR_MUTED);
          doc.text(formatShortDate(pay.date).slice(0, 5), cx + colW - 2, y + rowH * 0.66, {
            align: 'right',
          });
        } else {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.2);
          doc.setTextColor(195, 187, 180);
          doc.text('—', cx + colW / 2, y + rowH * 0.66, { align: 'center' });
        }
      });

      y += rowH;
    };

    renderPaymentRow('DP Awal', 0, (s) => s.dpPayment ?? undefined);
    for (let idx = 1; idx <= maxInstallments; idx++) {
      renderPaymentRow(`Ke-${idx}`, idx, (s) => s.installmentsByNumber[idx]);
    }

    // Summary Rows: TOTAL, Sisa, Harga
    const summarySpecs: Array<{
      label: string;
      bg: [number, number, number];
      bold: boolean;
      getVal: (s: KavlingSummary) => string;
    }> = [
      {
        label: 'TOTAL',
        bg: COLOR_MINT,
        bold: true,
        getVal: (s) => formatRupiah(s.totalPaid),
      },
      {
        label: 'Sisa',
        bg: COLOR_STONE_HEADER,
        bold: false,
        getVal: (s) => (s.derivedStatus === 'nonaktif' ? '—' : formatRupiah(s.remainingBalance)),
      },
      {
        label: 'Harga',
        bg: COLOR_STONE_ALT,
        bold: false,
        getVal: (s) => (s.derivedStatus === 'nonaktif' ? '—' : formatRupiah(s.kavling.totalPrice)),
      },
    ];

    const sumRowH = 5.6;
    summarySpecs.forEach((spec) => {
      doc.setFillColor(...spec.bg);
      doc.rect(MARGIN_X, y, CONTENT_W, sumRowH, 'F');
      doc.setDrawColor(...COLOR_BORDER);
      doc.setLineWidth(0.2);
      doc.line(MARGIN_X, y + sumRowH, PAGE_W - MARGIN_X, y + sumRowH);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(...COLOR_DARK);
      doc.text(spec.label, MARGIN_X + 2.5, y + 3.9);

      group.forEach((s, ci) => {
        const cx = MARGIN_X + labelColW + ci * colW;
        doc.line(cx, y, cx, y + sumRowH);
        doc.setFont('helvetica', spec.bold ? 'bold' : 'normal');
        doc.setFontSize(6.6);
        doc.text(spec.getVal(s), cx + 2, y + 3.9);
      });

      y += sumRowH;
    });
  });

  applyFootersToAllPages(doc);
  doc.save('Sheet_Cicilan_Kavling_RMD_Vertical.pdf');
}

/**
 * Exports Riwayat Kwitansi table as an A4 Landscape PDF archive.
 */
export function exportReceiptHistoryPdf(payments: PaymentReceipt[]): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const cols = [
    { label: 'Tanggal', w: CONTENT_W * 0.09, align: 'left' as const },
    { label: 'No. Kwitansi', w: CONTENT_W * 0.21, align: 'left' as const },
    { label: 'Nama Pemilik', w: CONTENT_W * 0.2, align: 'left' as const },
    { label: 'Kavling', w: CONTENT_W * 0.13, align: 'left' as const },
    { label: 'Periode', w: CONTENT_W * 0.12, align: 'left' as const },
    { label: 'Jenis', w: CONTENT_W * 0.11, align: 'left' as const },
    { label: 'Nominal', w: CONTENT_W * 0.14, align: 'right' as const },
  ];

  const totalAmount = payments.reduce((sum, p) => sum + p.amount, 0);
  let y = drawDocumentHeader(
    doc,
    'Riwayat Kwitansi Pembayaran — Kavling-RMD',
    `${payments.length} transaksi · Subtotal ${formatRupiah(totalAmount)}`,
  );

  const drawTableHeader = (topY: number): number => {
    doc.setFillColor(...COLOR_STONE_HEADER);
    doc.rect(MARGIN_X, topY, CONTENT_W, 7.6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR_DARK);
    let x = MARGIN_X;
    for (const c of cols) {
      const tx = c.align === 'right' ? x + c.w - 2.5 : x + 2.5;
      doc.text(c.label, tx, topY + 4.9, { align: c.align });
      x += c.w;
    }
    return topY + 7.6;
  };

  y = drawTableHeader(y);
  const rowH = 6.2;

  payments.forEach((p, idx) => {
    if (y + rowH > PAGE_H - MARGIN_BOTTOM - 9) {
      doc.addPage();
      y = drawDocumentHeader(
        doc,
        'Riwayat Kwitansi Pembayaran — Kavling-RMD',
        'Lanjutan arsip riwayat kwitansi',
      );
      y = drawTableHeader(y);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(...COLOR_STONE_ALT);
      doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
    }
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.15);
    doc.line(MARGIN_X, y + rowH, PAGE_W - MARGIN_X, y + rowH);

    const periodLabel = formatMonthKeyLabel(p.monthKey).full;
    const typeLabel = p.paymentType === 'DP' ? 'DP Awal' : `Angsuran Ke-${p.installmentNumber}`;
    const cells = [
      formatShortDate(p.date),
      truncateText(p.receiptNumber, 28),
      truncateText(p.ownerName, 26),
      truncateText(p.kavlingNo, 18),
      truncateText(periodLabel, 16),
      typeLabel,
      formatRupiah(p.amount),
    ];

    let x = MARGIN_X;
    cells.forEach((val, ci) => {
      const c = cols[ci];
      doc.setFont('helvetica', ci === 2 || ci === 6 ? 'bold' : 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(...COLOR_DARK);
      const tx = c.align === 'right' ? x + c.w - 2.5 : x + 2.5;
      doc.text(val, tx, y + 4.2, { align: c.align });
      x += c.w;
    });

    y += rowH;
  });

  if (y + 8 > PAGE_H - MARGIN_BOTTOM) {
    doc.addPage();
    y = drawDocumentHeader(
      doc,
      'Riwayat Kwitansi Pembayaran — Kavling-RMD',
      'Ringkasan total transaksi',
    );
  }

  doc.setFillColor(...COLOR_MINT);
  doc.rect(MARGIN_X, y, CONTENT_W, 7.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR_DARK);
  doc.text(`TOTAL (${payments.length} transaksi)`, MARGIN_X + 2.5, y + 5.1);
  doc.text(formatRupiah(totalAmount), PAGE_W - MARGIN_X - 2.5, y + 5.1, { align: 'right' });

  applyFootersToAllPages(doc);
  doc.save('Riwayat_Kwitansi_Kavling_RMD.pdf');
}

/**
 * Exports strictly the user-checked Ringkasan sections as a clean multi-section A4 Landscape PDF.
 */
export function exportDashboardPdf(
  payload: DashboardExportPayload,
  selectedKeys: DashboardExportSectionKey[],
): void {
  const blocks = buildSelectedDashboardBlocks(payload, selectedKeys);
  if (blocks.length === 0) return;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  let y = drawDocumentHeader(
    doc,
    'Ringkasan Keuangan — Kavling-RMD',
    `Periode ${payload.selectedMonthLabel} · ${blocks.length} bagian terpilih`,
  );

  for (const block of blocks) {
    if (block.rows.length === 0) continue;
    const headers = block.rows[0];
    const dataRows = block.rows.slice(1);
    const colCount = Math.max(1, headers.length);
    const colW = CONTENT_W / colCount;
    const headerH = 6.8;
    const rowH = 6.1;

    // Start new page if section title + header + first row won't fit cleanly
    if (y + 10 + headerH + rowH > PAGE_H - MARGIN_BOTTOM) {
      doc.addPage();
      y = drawDocumentHeader(
        doc,
        'Ringkasan Keuangan — Kavling-RMD',
        `Periode ${payload.selectedMonthLabel} (lanjutan)`,
      );
    }

    // Section heading
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.6);
    doc.setTextColor(...COLOR_DARK);
    doc.text(block.title, MARGIN_X, y + 4.2);
    y += 6.2;

    const drawBlockHeader = (topY: number): number => {
      doc.setFillColor(...COLOR_STONE_HEADER);
      doc.rect(MARGIN_X, topY, CONTENT_W, headerH, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...COLOR_DARK);
      headers.forEach((h, ci) => {
        const str = String(h ?? '');
        const isNumericCol =
          /\(Rp\)|%\)|Bulan Kosong|Jumlah Transaksi|Peringkat|No\./i.test(str) &&
          ci > 0;
        const tx = isNumericCol ? MARGIN_X + (ci + 1) * colW - 2.5 : MARGIN_X + ci * colW + 2.5;
        doc.text(truncateText(str, 28), tx, topY + 4.5, {
          align: isNumericCol ? 'right' : 'left',
        });
      });
      return topY + headerH;
    };

    y = drawBlockHeader(y);

    dataRows.forEach((row, rIdx) => {
      if (y + rowH > PAGE_H - MARGIN_BOTTOM - 4) {
        doc.addPage();
        y = drawDocumentHeader(
          doc,
          'Ringkasan Keuangan — Kavling-RMD',
          `${block.title} (lanjutan)`,
        );
        y = drawBlockHeader(y);
      }

      const isTotalRow = String(row[0] ?? '') === 'TOTAL';
      if (isTotalRow) {
        doc.setFillColor(...COLOR_MINT);
        doc.rect(MARGIN_X, y, CONTENT_W, rowH + 0.6, 'F');
      } else if (rIdx % 2 === 1) {
        doc.setFillColor(...COLOR_STONE_ALT);
        doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'F');
      }

      doc.setDrawColor(...COLOR_BORDER);
      doc.setLineWidth(0.15);
      doc.line(MARGIN_X, y + rowH, PAGE_W - MARGIN_X, y + rowH);

      row.forEach((cell, ci) => {
        const headerStr = String(headers[ci] ?? '');
        const isNumericCol =
          /\(Rp\)|%\)|Bulan Kosong|Jumlah Transaksi|Peringkat|No\./i.test(headerStr) && ci > 0;
        const rawVal = cell;
        let displayVal = String(rawVal ?? '');
        if (typeof rawVal === 'number' && /\(Rp\)/i.test(headerStr)) {
          displayVal = formatRupiah(rawVal);
        } else if (typeof rawVal === 'number' && /%\)/i.test(headerStr)) {
          displayVal = `${rawVal}%`;
        } else if (
          typeof rawVal === 'number' &&
          ci === 1 &&
          block.rows[0][0] === 'Indikator' &&
          /\(Rp\)/i.test(String(row[0] ?? ''))
        ) {
          displayVal = formatRupiah(rawVal);
        } else if (
          typeof rawVal === 'number' &&
          ci === 1 &&
          block.rows[0][0] === 'Indikator' &&
          /%\)/i.test(String(row[0] ?? ''))
        ) {
          displayVal = `${rawVal}%`;
        }

        doc.setFont('helvetica', isTotalRow || ci === 0 ? 'bold' : 'normal');
        doc.setFontSize(7.1);
        doc.setTextColor(...COLOR_DARK);
        const alignRight =
          isNumericCol || (block.rows[0][0] === 'Indikator' && ci === 1);
        const tx = alignRight ? MARGIN_X + (ci + 1) * colW - 2.5 : MARGIN_X + ci * colW + 2.5;
        doc.text(truncateText(displayVal, 34), tx, y + 4.1, {
          align: alignRight ? 'right' : 'left',
        });
      });

      y += isTotalRow ? rowH + 0.6 : rowH;
    });

    y += 7;
  }

  applyFootersToAllPages(doc);
  doc.save('Ringkasan_Kavling_RMD.pdf');
}
