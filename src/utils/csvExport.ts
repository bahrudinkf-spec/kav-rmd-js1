import type { KavlingSummary, MonthlyReportRow, PaymentReceipt } from '../types/kavling';
import { formatMonthKeyLabel, getMaxInstallmentColumns } from './kavlingMath';
import {
  buildSelectedDashboardBlocks,
  type DashboardExportPayload,
  type DashboardExportSectionKey,
} from './dashboardExport';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const neutralized =
    typeof value === 'string' && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (neutralized.includes(',') || neutralized.includes('"') || neutralized.includes('\n')) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Pure vertical matrix builder: owners as columns, DP & Ke-1..Ke-N as vertical rows.
 */
export function buildVerticalKavlingRows(
  summaries: KavlingSummary[],
): (string | number)[][] {
  const maxCols = getMaxInstallmentColumns(summaries, 12);

  const kavlingNoRow: (string | number)[] = ['NO. KAVLING'];
  const ownerRow: (string | number)[] = ['NAMA PEMILIK'];
  const phoneRow: (string | number)[] = ['WHATSAPP'];

  for (const s of summaries) {
    kavlingNoRow.push(s.kavling.kavlingNo);
    ownerRow.push(s.kavling.ownerName);
    phoneRow.push(s.kavling.phone || '');
  }

  const dpRow: (string | number)[] = ['DP Awal'];
  for (const s of summaries) {
    if (s.dpPayment) {
      dpRow.push(`${s.dpPaid} (${s.dpPayment.date})`);
    } else if (s.dpPaid > 0) {
      dpRow.push(s.dpPaid);
    } else {
      dpRow.push('');
    }
  }

  const installmentRows: (string | number)[][] = [];
  for (let num = 1; num <= maxCols; num += 1) {
    const row: (string | number)[] = [`Cicilan Ke-${num}`];
    for (const s of summaries) {
      const payment = s.installmentsByNumber[num];
      row.push(payment ? `${payment.amount} (${payment.date})` : '');
    }
    installmentRows.push(row);
  }

  const totalPriceRow: (string | number)[] = ['Harga Kavling (Rp)'];
  const totalPaidRow: (string | number)[] = ['Total Terbayar (Rp)'];
  const remainingRow: (string | number)[] = ['Sisa Kewajiban (Rp)'];
  const progressRow: (string | number)[] = ['Progres (%)'];
  const statusRow: (string | number)[] = ['Status'];

  for (const s of summaries) {
    totalPriceRow.push(s.kavling.totalPrice);
    totalPaidRow.push(s.totalPaid);
    remainingRow.push(s.remainingBalance);
    progressRow.push(s.progressPercent);
    statusRow.push(s.derivedStatus.toUpperCase());
  }

  return [
    kavlingNoRow,
    ownerRow,
    phoneRow,
    dpRow,
    ...installmentRows,
    totalPriceRow,
    totalPaidRow,
    remainingRow,
    progressRow,
    statusRow,
  ];
}

export function buildMonthlyReportRows(rows: MonthlyReportRow[]): (string | number)[][] {
  const headers: (string | number)[] = [
    'Periode',
    'Jumlah Transaksi',
    'Penerimaan DP (Rp)',
    'Penerimaan Angsuran (Rp)',
    'Total Penerimaan (Rp)',
  ];

  const dataRows: (string | number)[][] = rows.map((r) => [
    r.fullLabel,
    r.transactionCount,
    r.dpTotal,
    r.installmentTotal,
    r.grandTotal,
  ]);

  if (rows.length > 0) {
    const totalTrx = rows.reduce((sum, r) => sum + r.transactionCount, 0);
    const totalDp = rows.reduce((sum, r) => sum + r.dpTotal, 0);
    const totalInst = rows.reduce((sum, r) => sum + r.installmentTotal, 0);
    const totalGrand = rows.reduce((sum, r) => sum + r.grandTotal, 0);
    dataRows.push(['TOTAL', totalTrx, totalDp, totalInst, totalGrand]);
  }

  return [headers, ...dataRows];
}

export function buildReceiptHistoryRows(payments: PaymentReceipt[]): (string | number)[][] {
  const headers: (string | number)[] = [
    'No. Kwitansi',
    'Tanggal',
    'Periode',
    'No. Kavling',
    'Nama Pemilik',
    'Jenis',
    'Cicilan Ke-',
    'Nominal (Rp)',
    'Penerima',
    'Catatan',
  ];

  const dataRows: (string | number)[][] = payments.map((p) => [
    p.receiptNumber,
    p.date,
    formatMonthKeyLabel(p.monthKey).full,
    p.kavlingNo,
    p.ownerName,
    p.paymentType === 'DP' ? 'DP Awal' : 'Angsuran',
    p.paymentType === 'DP' ? 0 : p.installmentNumber,
    p.amount,
    p.receiverName,
    p.notes || '',
  ]);

  if (payments.length > 0) {
    const totalAmount = payments.reduce((sum, p) => sum + p.amount, 0);
    dataRows.push([
      'TOTAL',
      '',
      `${payments.length} transaksi`,
      '',
      '',
      '',
      '',
      totalAmount,
      '',
      '',
    ]);
  }

  return [headers, ...dataRows];
}

export function exportVerticalKavlingCsv(summaries: KavlingSummary[]): void {
  const csv = buildVerticalKavlingRows(summaries)
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\n');

  triggerCsvDownload('Sheet_Cicilan_Kavling_RMD_Vertical.csv', csv);
}

export function exportMonthlyReportCsv(rows: MonthlyReportRow[]): void {
  const csv = buildMonthlyReportRows(rows)
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\n');

  triggerCsvDownload('Laporan_Keuangan_Bulanan_Kavling_RMD.csv', csv);
}

export function exportReceiptHistoryCsv(payments: PaymentReceipt[]): void {
  const csv = buildReceiptHistoryRows(payments)
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\n');

  triggerCsvDownload('Riwayat_Kwitansi_Kavling_RMD.csv', csv);
}

export function exportDashboardCsv(
  payload: DashboardExportPayload,
  selectedKeys: DashboardExportSectionKey[],
): void {
  const blocks = buildSelectedDashboardBlocks(payload, selectedKeys);
  if (blocks.length === 0) return;

  const csvSections = blocks.map((block) => {
    const titleLine = escapeCsvCell(block.title);
    const bodyLines = block.rows.map((row) => row.map(escapeCsvCell).join(','));
    return [titleLine, ...bodyLines].join('\n');
  });

  triggerCsvDownload('Ringkasan_Kavling_RMD.csv', csvSections.join('\n\n'));
}
