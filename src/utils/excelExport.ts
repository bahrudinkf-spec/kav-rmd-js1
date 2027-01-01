import * as XLSX from 'xlsx';
import type { KavlingSummary, MonthlyReportRow, PaymentReceipt } from '../types/kavling';
import {
  buildMonthlyReportRows,
  buildReceiptHistoryRows,
  buildVerticalKavlingRows,
} from './csvExport';
import {
  buildSelectedDashboardBlocks,
  type DashboardExportPayload,
  type DashboardExportSectionKey,
} from './dashboardExport';

function buildOwnerSummaryRows(summaries: KavlingSummary[]): (string | number)[][] {
  const headers: (string | number)[] = [
    'No. Kavling',
    'Nama Pemilik',
    'WhatsApp',
    'Harga Kavling (Rp)',
    'DP Awal (Rp)',
    'Jumlah Cicilan',
    'Total Terbayar (Rp)',
    'Sisa Kewajiban (Rp)',
    'Progres (%)',
    'Status',
  ];

  const rows: (string | number)[][] = summaries.map((s) => [
    s.kavling.kavlingNo,
    s.kavling.ownerName,
    s.kavling.phone || '',
    s.kavling.totalPrice,
    s.dpPaid,
    s.installmentCount,
    s.totalPaid,
    s.remainingBalance,
    s.progressPercent,
    s.derivedStatus.toUpperCase(),
  ]);

  if (summaries.length > 0) {
    const totalPrice = summaries.reduce((sum, s) => sum + s.kavling.totalPrice, 0);
    const totalDp = summaries.reduce((sum, s) => sum + s.dpPaid, 0);
    const totalCount = summaries.reduce((sum, s) => sum + s.installmentCount, 0);
    const totalPaid = summaries.reduce((sum, s) => sum + s.totalPaid, 0);
    const totalRemaining = summaries.reduce((sum, s) => sum + s.remainingBalance, 0);
    rows.push([
      'TOTAL',
      `${summaries.length} Unit`,
      '',
      totalPrice,
      totalDp,
      totalCount,
      totalPaid,
      totalRemaining,
      totalPrice > 0 ? Number(((totalPaid / totalPrice) * 100).toFixed(1)) : 0,
      '',
    ]);
  }

  return [headers, ...rows];
}

function autoFitColumns(rows: (string | number)[][], minW = 12, maxW = 36): XLSX.ColInfo[] {
  const colCount = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const cols: XLSX.ColInfo[] = [];
  for (let c = 0; c < colCount; c += 1) {
    let maxLen = minW;
    for (const r of rows) {
      const val = r[c];
      if (val !== undefined && val !== null) {
        const len = String(val).length + 3;
        if (len > maxLen) maxLen = len;
      }
    }
    cols.push({ wch: Math.min(maxW, maxLen) });
  }
  return cols;
}

export function exportVerticalKavlingExcel(summaries: KavlingSummary[]): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Vertical matrix matching the Data Kavling screen
  const matrixRows = buildVerticalKavlingRows(summaries);
  const wsMatrix = XLSX.utils.aoa_to_sheet(matrixRows);
  wsMatrix['!cols'] = autoFitColumns(matrixRows, 16, 26);
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'Cicilan Kavling');

  // Sheet 2: Clean flat owner summary table for Excel filtering / totals
  const summaryRows = buildOwnerSummaryRows(summaries);
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = autoFitColumns(summaryRows, 14, 30);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Pemilik');

  XLSX.writeFile(wb, 'Sheet_Cicilan_Kavling_RMD_Vertical.xlsx');
}

export function exportMonthlyReportExcel(rows: MonthlyReportRow[]): void {
  const wb = XLSX.utils.book_new();
  const data = buildMonthlyReportRows(rows);
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = autoFitColumns(data, 16, 28);
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan Bulanan');
  XLSX.writeFile(wb, 'Laporan_Keuangan_Bulanan_Kavling_RMD.xlsx');
}

export function exportReceiptHistoryExcel(payments: PaymentReceipt[]): void {
  const wb = XLSX.utils.book_new();
  const data = buildReceiptHistoryRows(payments);
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = autoFitColumns(data, 14, 32);
  XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Kwitansi');
  XLSX.writeFile(wb, 'Riwayat_Kwitansi_Kavling_RMD.xlsx');
}

export function exportDashboardExcel(
  payload: DashboardExportPayload,
  selectedKeys: DashboardExportSectionKey[],
): void {
  const blocks = buildSelectedDashboardBlocks(payload, selectedKeys);
  if (blocks.length === 0) return;

  const wb = XLSX.utils.book_new();
  for (const block of blocks) {
    const safeSheetName = block.sheetName.slice(0, 31);
    const ws = XLSX.utils.aoa_to_sheet(block.rows);
    ws['!cols'] = autoFitColumns(block.rows, 14, 32);
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  }
  XLSX.writeFile(wb, 'Ringkasan_Kavling_RMD.xlsx');
}
