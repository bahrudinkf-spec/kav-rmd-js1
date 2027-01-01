import type {
  DashboardMetrics,
  KavlingDisciplineItem,
  MonthlyReportRow,
  PaymentReceipt,
} from '../types/kavling';
import { formatMonthKeyLabel, formatRupiah, formatShortDate } from './kavlingMath';

export type DashboardExportFormat = 'csv' | 'excel' | 'pdf';

export type DashboardExportSectionKey =
  | 'penerimaanBulanIni'
  | 'sudahBayarBulanIni'
  | 'akumulasiKas'
  | 'unitKavling'
  | 'penyicilTertertib'
  | 'kurangTertib'
  | 'laporanBulanan'
  | 'kwitansiTerbaru';

export interface DashboardExportSectionMeta {
  key: DashboardExportSectionKey;
  title: string;
  description: string;
}

export const DASHBOARD_EXPORT_SECTIONS: DashboardExportSectionMeta[] = [
  {
    key: 'penerimaanBulanIni',
    title: 'Penerimaan Bulan Ini',
    description: 'Total masuk, jumlah transaksi, rincian DP & angsuran bulan terpilih',
  },
  {
    key: 'sudahBayarBulanIni',
    title: 'Sudah Bayar Bulan Ini',
    description: 'Daftar nama pemilik, nomor kavling, tahap, dan nominal bulan terpilih',
  },
  {
    key: 'akumulasiKas',
    title: 'Akumulasi Kas (Total Penerimaan)',
    description: 'Total seluruh penerimaan, target kontrak, dan persentase capaian',
  },
  {
    key: 'unitKavling',
    title: 'Unit Kavling',
    description: 'Total unit, kavling aktif, lunas, tersedia, dan jumlah kwitansi',
  },
  {
    key: 'penyicilTertertib',
    title: 'Penyicil Tertertib',
    description: 'Daftar pemilik dengan rutinitas pembayaran bulanan terbaik',
  },
  {
    key: 'kurangTertib',
    title: 'Kurang Tertib',
    description: 'Daftar 1–3 pemilik tidak rutin bayar per bulan & total < Rp 45 jt',
  },
  {
    key: 'laporanBulanan',
    title: 'Laporan Keuangan Bulanan',
    description: 'Tabel rekap penerimaan DP & angsuran sesuai filter tahun aktif',
  },
  {
    key: 'kwitansiTerbaru',
    title: 'Kwitansi Terbaru',
    description: 'Daftar 5 transaksi kwitansi terakhir yang tercatat',
  },
];

export const ALL_DASHBOARD_EXPORT_KEYS: DashboardExportSectionKey[] =
  DASHBOARD_EXPORT_SECTIONS.map((s) => s.key);

export interface DashboardExportPayload {
  selectedMonthLabel: string;
  selectedYearLabel: string;
  availableKavlingCount: number;
  metrics: DashboardMetrics;
  currentMonthRow: MonthlyReportRow | null;
  currentMonthPayments: PaymentReceipt[];
  mostDisciplined: KavlingDisciplineItem[];
  needsAttention: KavlingDisciplineItem[];
  referenceMonthLabel: string;
  monthlyReportRows: MonthlyReportRow[];
  recentPayments: PaymentReceipt[];
}

export interface ExportTableBlock {
  key: DashboardExportSectionKey;
  sheetName: string;
  title: string;
  rows: (string | number)[][];
}

/**
 * Pure builder returning strictly the selected Ringkasan sections as tabular blocks
 * so CSV, Excel, and PDF exports all stay perfectly consistent and testable.
 */
export function buildSelectedDashboardBlocks(
  payload: DashboardExportPayload,
  selectedKeys: DashboardExportSectionKey[],
): ExportTableBlock[] {
  const selectedSet = new Set(selectedKeys);
  const blocks: ExportTableBlock[] = [];

  if (selectedSet.has('penerimaanBulanIni')) {
    const dp = payload.currentMonthRow?.dpTotal ?? 0;
    const inst = payload.currentMonthRow?.installmentTotal ?? 0;
    blocks.push({
      key: 'penerimaanBulanIni',
      sheetName: 'Penerimaan Bulan Ini',
      title: `Penerimaan Bulan Ini (${payload.selectedMonthLabel})`,
      rows: [
        ['Indikator', 'Nilai'],
        ['Periode', payload.selectedMonthLabel],
        ['Total Penerimaan Bulan Ini (Rp)', payload.metrics.currentMonthTotal],
        ['Jumlah Transaksi', payload.metrics.currentMonthCount],
        ['Penerimaan DP (Rp)', dp],
        ['Penerimaan Angsuran (Rp)', inst],
      ],
    });
  }

  if (selectedSet.has('sudahBayarBulanIni')) {
    const rows: (string | number)[][] = [
      ['No.', 'Nama Pemilik', 'No. Kavling', 'Jenis', 'Tanggal', 'Nominal (Rp)'],
    ];
    payload.currentMonthPayments.forEach((p, idx) => {
      rows.push([
        idx + 1,
        p.ownerName,
        p.kavlingNo,
        p.paymentType === 'DP' ? 'DP Awal' : `Angsuran Ke-${p.installmentNumber}`,
        formatShortDate(p.date),
        p.amount,
      ]);
    });
    if (payload.currentMonthPayments.length > 0) {
      const sum = payload.currentMonthPayments.reduce((acc, p) => acc + p.amount, 0);
      rows.push(['TOTAL', `${payload.currentMonthPayments.length} transaksi`, '', '', '', sum]);
    }
    blocks.push({
      key: 'sudahBayarBulanIni',
      sheetName: 'Sudah Bayar',
      title: `Sudah Bayar Bulan Ini (${payload.selectedMonthLabel})`,
      rows,
    });
  }

  if (selectedSet.has('akumulasiKas')) {
    blocks.push({
      key: 'akumulasiKas',
      sheetName: 'Akumulasi Kas',
      title: 'Akumulasi Kas (Total Penerimaan)',
      rows: [
        ['Indikator', 'Nilai'],
        ['Total Penerimaan (Rp)', payload.metrics.totalCollected],
        ['Target Nilai Kontrak (Rp)', payload.metrics.totalContractValue],
        ['Persentase Pencapaian (%)', payload.metrics.collectionRate],
      ],
    });
  }

  if (selectedSet.has('unitKavling')) {
    blocks.push({
      key: 'unitKavling',
      sheetName: 'Unit Kavling',
      title: 'Ringkasan Unit Kavling',
      rows: [
        ['Indikator', 'Nilai'],
        ['Total Unit Kavling', payload.metrics.totalKavlingCount],
        ['Kavling Aktif', payload.metrics.activeKavlingCount],
        ['Kavling Lunas', payload.metrics.paidOffKavlingCount],
        ['Kavling Tersedia', payload.availableKavlingCount],
        ['Total Kwitansi Tercatat', payload.metrics.totalReceiptsCount],
      ],
    });
  }

  if (selectedSet.has('penyicilTertertib')) {
    const rows: (string | number)[][] = [
      ['Peringkat', 'Nama Pemilik', 'No. Kavling', 'Rutin (bln)', 'Total Terbayar (Rp)', 'Tingkat (%)'],
    ];
    payload.mostDisciplined.forEach((item, idx) => {
      rows.push([
        idx + 1,
        item.summary.kavling.ownerName,
        item.summary.kavling.kavlingNo,
        `${item.paidMonthsCount}/${item.expectedMonths}`,
        item.totalPaid,
        item.routineRate,
      ]);
    });
    blocks.push({
      key: 'penyicilTertertib',
      sheetName: 'Penyicil Tertertib',
      title: `Penyicil Tertertib (s/d ${payload.referenceMonthLabel})`,
      rows,
    });
  }

  if (selectedSet.has('kurangTertib')) {
    const rows: (string | number)[][] = [
      [
        'No.',
        'Nama Pemilik',
        'No. Kavling',
        'Rutin (bln)',
        'Bulan Kosong',
        'Total Terbayar (Rp)',
        'Tingkat (%)',
      ],
    ];
    payload.needsAttention.forEach((item, idx) => {
      rows.push([
        idx + 1,
        item.summary.kavling.ownerName,
        item.summary.kavling.kavlingNo,
        `${item.paidMonthsCount}/${item.expectedMonths}`,
        item.missedMonthsCount,
        item.totalPaid,
        item.routineRate,
      ]);
    });
    blocks.push({
      key: 'kurangTertib',
      sheetName: 'Kurang Tertib',
      title: 'Kurang Tertib (Tidak rutin & total < Rp 45 jt)',
      rows,
    });
  }

  if (selectedSet.has('laporanBulanan')) {
    const rows: (string | number)[][] = [
      [
        'Periode',
        'Jumlah Transaksi',
        'Penerimaan DP (Rp)',
        'Penerimaan Angsuran (Rp)',
        'Total Penerimaan (Rp)',
      ],
    ];
    payload.monthlyReportRows.forEach((r) => {
      rows.push([r.fullLabel, r.transactionCount, r.dpTotal, r.installmentTotal, r.grandTotal]);
    });
    if (payload.monthlyReportRows.length > 0) {
      rows.push([
        'TOTAL',
        payload.monthlyReportRows.reduce((s, r) => s + r.transactionCount, 0),
        payload.monthlyReportRows.reduce((s, r) => s + r.dpTotal, 0),
        payload.monthlyReportRows.reduce((s, r) => s + r.installmentTotal, 0),
        payload.monthlyReportRows.reduce((s, r) => s + r.grandTotal, 0),
      ]);
    }
    blocks.push({
      key: 'laporanBulanan',
      sheetName: 'Laporan Bulanan',
      title: `Laporan Keuangan Bulanan (${payload.selectedYearLabel})`,
      rows,
    });
  }

  if (selectedSet.has('kwitansiTerbaru')) {
    const rows: (string | number)[][] = [
      ['Tanggal', 'No. Kwitansi', 'Nama Pemilik', 'No. Kavling', 'Periode', 'Jenis', 'Nominal (Rp)'],
    ];
    payload.recentPayments.forEach((p) => {
      rows.push([
        formatShortDate(p.date),
        p.receiptNumber,
        p.ownerName,
        p.kavlingNo,
        formatMonthKeyLabel(p.monthKey).full,
        p.paymentType === 'DP' ? 'DP Awal' : `Angsuran Ke-${p.installmentNumber}`,
        p.amount,
      ]);
    });
    blocks.push({
      key: 'kwitansiTerbaru',
      sheetName: 'Kwitansi Terbaru',
      title: 'Kwitansi Terbaru (5 Terakhir)',
      rows,
    });
  }

  return blocks;
}

export function formatExportAmountSummary(payload: DashboardExportPayload): string {
  return formatRupiah(payload.metrics.currentMonthTotal);
}
