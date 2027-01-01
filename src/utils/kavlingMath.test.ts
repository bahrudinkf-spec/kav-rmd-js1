import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReceiptPdfFilename,
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  computeAllKavlingSummaries,
  computeDashboardMetrics,
  computeMonthlyFinancialReport,
  computePaymentDisciplineReport,
  formatIndonesianDate,
  formatPeriodShort,
  formatRupiah,
  generatePaymentDescription,
  generateReceiptNumber,
  normalizeWhatsAppPhone,
  toTerbilangRupiah,
} from './kavlingMath';
import {
  buildMonthlyReportRows,
  buildReceiptHistoryRows,
  buildVerticalKavlingRows,
} from './csvExport';
import {
  ALL_DASHBOARD_EXPORT_KEYS,
  buildSelectedDashboardBlocks,
} from './dashboardExport';
import { DEFAULT_ORG_SETTINGS, INITIAL_KAVLINGS, INITIAL_PAYMENTS } from '../data/seedData';
import type { PaymentReceipt } from '../types/kavling';

test('toTerbilangRupiah formats Indonesian currency words accurately', () => {
  assert.equal(toTerbilangRupiah(1_000_000), '# Satu Juta Rupiah #');
  assert.equal(toTerbilangRupiah(10_000_000), '# Sepuluh Juta Rupiah #');
  assert.equal(toTerbilangRupiah(1_500_000), '# Satu Juta Lima Ratus Ribu Rupiah #');
  assert.equal(toTerbilangRupiah(2_750_000), '# Dua Juta Tujuh Ratus Lima Puluh Ribu Rupiah #');
  assert.equal(toTerbilangRupiah(11_000), '# Sebelas Ribu Rupiah #');
  assert.equal(toTerbilangRupiah(0), '# Nol Rupiah #');
});

test('all 14 kavlings match exact source totals and grand total Rp 376.500.000', () => {
  const summaries = computeAllKavlingSummaries(INITIAL_KAVLINGS, INITIAL_PAYMENTS);
  assert.equal(summaries.length, 14);

  const expectedTotals: Record<number, { owner: string; total: number }> = {
    1: { owner: 'BANGUN ARDIANTO - GND', total: 30_000_000 },
    2: { owner: 'H. SHOLEHUDIN - CNR', total: 53_000_000 },
    3: { owner: 'ARI WIBOWO - BIG', total: 58_000_000 },
    4: { owner: 'ISLAHUDIN - PSG', total: 31_500_000 },
    5: { owner: 'DAWUD S - GND', total: 26_000_000 },
    6: { owner: 'ABI ARIO H - BJY', total: 22_000_000 },
    7: { owner: 'BELUM TERISI (TERSEDIA)', total: 0 },
    8: { owner: 'YONI WIJAYA - BIG', total: 40_500_000 },
    9: { owner: 'HAFIDH - PSG', total: 16_000_000 },
    10: { owner: 'ASROFUL ANAM - BIG', total: 12_250_000 },
    11: { owner: 'SARIMAN - BIG', total: 30_000_000 },
    12: { owner: 'GIATNO-BIG', total: 14_750_000 },
    13: { owner: 'AFRIZAL K - BJY', total: 25_500_000 },
    14: { owner: 'INDAH T - BIG', total: 17_000_000 },
  };

  for (const s of summaries) {
    const exp = expectedTotals[s.kavling.kavlingNumber];
    assert.ok(exp, `Unexpected kavling number ${s.kavling.kavlingNumber}`);
    assert.equal(s.kavling.ownerName, exp.owner);
    assert.equal(s.totalPaid, exp.total, `Total mismatch for Kavling ${s.kavling.kavlingNumber}`);
  }

  const metrics = computeDashboardMetrics(summaries, INITIAL_PAYMENTS, '2026-12');
  assert.equal(metrics.totalCollected, 376_500_000);
});

test('ABI ARIO H - BJY matches the exact CSV attachment numbers before and after Angsuran Ke-13', () => {
  const summaries = computeAllKavlingSummaries(INITIAL_KAVLINGS, INITIAL_PAYMENTS);
  const abi = summaries.find((s) => s.kavling.ownerName === 'ABI ARIO H - BJY');
  assert.ok(abi, 'ABI ARIO H - BJY should exist in seed data');

  assert.equal(abi.kavling.kavlingNo, 'KAVLING NO. 6');
  assert.equal(abi.dpPaid, 10_000_000);
  assert.equal(abi.installmentCount, 12);
  assert.equal(abi.nextInstallmentNumber, 13);
  assert.equal(abi.totalPaid, 22_000_000);
  assert.equal(abi.remainingBalance, 38_000_000);

  const receiptNo = generateReceiptNumber(abi.nextInstallmentNumber, '2026-12-17', 'ANGSURAN');
  assert.equal(receiptNo, 'NO. YRJM/KAV/13/XII/2026');

  const desc = generatePaymentDescription(
    abi.nextInstallmentNumber,
    'ANGSURAN',
    abi.kavling.objectDescription,
    abi.kavling.kavlingNumber,
  );
  assert.equal(
    desc,
    'Angsuran Ke-13 - Pembelian Tanah Kavling ukuran ±60m2 di Jalan katapang 001, Putat Nutug, Ciseeng, Jawa Barat. (No Kavling - 06)',
  );

  assert.equal(formatIndonesianDate('2026-12-17'), '17 Desember 2026');
  assert.equal(formatPeriodShort('2026-12-17'), 'Des/2026');

  const newReceipt: PaymentReceipt = {
    id: 'pay_abi_13',
    kavlingId: abi.kavling.id,
    kavlingNumber: abi.kavling.kavlingNumber,
    kavlingNo: abi.kavling.kavlingNo,
    ownerName: abi.kavling.ownerName,
    paymentType: 'ANGSURAN',
    installmentNumber: 13,
    amount: 1_000_000,
    date: '2026-12-17',
    monthKey: '2026-12',
    receiptNumber: receiptNo,
    terbilang: toTerbilangRupiah(1_000_000),
    description: desc,
    receiverName: DEFAULT_ORG_SETTINGS.defaultReceiverName,
    receiverTitle: DEFAULT_ORG_SETTINGS.defaultReceiverTitle,
    issuePlace: DEFAULT_ORG_SETTINGS.defaultIssuePlace,
    notes: '',
  };

  const updatedPayments = [...INITIAL_PAYMENTS, newReceipt];
  const updatedSummaries = computeAllKavlingSummaries(INITIAL_KAVLINGS, updatedPayments);
  const abiAfter = updatedSummaries.find((s) => s.kavling.ownerName === 'ABI ARIO H - BJY')!;

  assert.equal(abiAfter.installmentCount, 13);
  assert.equal(abiAfter.nextInstallmentNumber, 14);
  assert.equal(abiAfter.totalPaid, 23_000_000);
  assert.equal(abiAfter.remainingBalance, 37_000_000);

  const metricsBefore = computeDashboardMetrics(summaries, INITIAL_PAYMENTS, '2026-12');
  const metricsAfter = computeDashboardMetrics(updatedSummaries, updatedPayments, '2026-12');
  assert.equal(metricsAfter.totalCollected - metricsBefore.totalCollected, 1_000_000);
  assert.equal(metricsAfter.currentMonthTotal - metricsBefore.currentMonthTotal, 1_000_000);
});

test('computeMonthlyFinancialReport aggregates monthly DP and Angsuran accurately', () => {
  const report = computeMonthlyFinancialReport(INITIAL_PAYMENTS);
  assert.ok(report.length >= 12, 'Should contain Apr 2025 through Dec 2026');
  const sumOfMonths = report.reduce((sum, r) => sum + r.grandTotal, 0);
  assert.equal(sumOfMonths, 376_500_000);
});

test('WhatsApp normalization and message formatting work cleanly', () => {
  assert.equal(normalizeWhatsAppPhone('0812-3456-7890'), '6281234567890');
  assert.equal(normalizeWhatsAppPhone('+62 811 2233 4455'), '6281122334455');
  assert.equal(normalizeWhatsAppPhone('81399887766'), '6281399887766');

  const summaries = computeAllKavlingSummaries(INITIAL_KAVLINGS, INITIAL_PAYMENTS);
  const abi = summaries.find((s) => s.kavling.ownerName === 'ABI ARIO H - BJY')!;
  const latest = abi.installmentPayments[abi.installmentPayments.length - 1];
  const msg = buildWhatsAppMessage(latest, abi, DEFAULT_ORG_SETTINGS);
  assert.ok(msg.includes('ABI ARIO H - BJY'));
  assert.ok(msg.includes(formatRupiah(latest.amount)));
  const url = buildWhatsAppUrl('081288066006', msg);
  assert.ok(url.startsWith('https://wa.me/6281288066006'));
});

test('computePaymentDisciplineReport identifies routine payers and 1-3 less disciplined (< 45jt)', () => {
  const summaries = computeAllKavlingSummaries(INITIAL_KAVLINGS, INITIAL_PAYMENTS);
  const report = computePaymentDisciplineReport(summaries, INITIAL_PAYMENTS);

  // Reference month is Nov 2026 (latest broad collection month with >= 2 transactions)
  assert.equal(report.referenceMonthKey, '2026-11');
  assert.equal(report.thresholdAmount, 45_000_000);

  // Top 3 Penyicil Tertertib: 100% monthly consistency ordered by longest streak
  assert.equal(report.mostDisciplined.length, 3);
  assert.deepEqual(
    report.mostDisciplined.map((i) => i.summary.kavling.ownerName),
    ['ARI WIBOWO - BIG', 'DAWUD S - GND', 'ABI ARIO H - BJY'],
  );
  for (const item of report.mostDisciplined) {
    assert.equal(item.routineRate, 100);
    assert.equal(item.missedMonthsCount, 0);
  }

  // Kurang Tertib (1-3 orang): non-routine AND totalPaid < Rp 45.000.000
  assert.equal(report.needsAttention.length, 3);
  assert.deepEqual(
    report.needsAttention.map((i) => i.summary.kavling.ownerName),
    ['ASROFUL ANAM - BIG', 'GIATNO-BIG', 'SARIMAN - BIG'],
  );

  for (const item of report.needsAttention) {
    assert.ok(item.totalPaid < 45_000_000, `${item.summary.kavling.ownerName} must be < 45jt`);
    assert.ok(item.missedMonthsCount > 0, `${item.summary.kavling.ownerName} must have missed months`);
  }

  // H. SHOLEHUDIN - CNR has Rp 53jt (>= 45jt), so must NOT be in Kurang Tertib
  assert.ok(
    !report.needsAttention.some((i) => i.summary.kavling.ownerName === 'H. SHOLEHUDIN - CNR'),
    'Owners with totalPaid >= 45jt must be excluded from Kurang Tertib',
  );

  // Kavling No. 7 (BELUM TERISI / nonaktif) must NOT appear in either list
  assert.ok(
    !report.mostDisciplined.some((i) => i.summary.kavling.kavlingNumber === 7) &&
      !report.needsAttention.some((i) => i.summary.kavling.kavlingNumber === 7),
    'Empty nonaktif kavling must be excluded from discipline rankings',
  );
});

test('buildReceiptPdfFilename includes owner, kavling no, month, cycle, and installment amount', () => {
  assert.equal(
    buildReceiptPdfFilename({
      ownerName: 'ABI ARIO H - BJY',
      kavlingNo: 'KAVLING NO. 6',
      kavlingNumber: 6,
      monthKey: '2026-12',
      date: '2026-12-10',
      paymentType: 'ANGSURAN',
      installmentNumber: 12,
      amount: 1_000_000,
    }),
    'ABI ARIO H - BJY-KAVLING NO. 6_Desember 2026_Cicilan ke-12_Rp 1.000.000.pdf',
  );

  assert.equal(
    buildReceiptPdfFilename({
      ownerName: 'BANGUN ARDIANTO / GND',
      kavlingNo: 'KAVLING NO. 1',
      kavlingNumber: 1,
      monthKey: '2025-04',
      date: '2025-04-10',
      paymentType: 'DP',
      installmentNumber: 0,
      amount: 5_000_000,
    }),
    'BANGUN ARDIANTO GND-KAVLING NO. 1_April 2025_DP Awal_Rp 5.000.000.pdf',
  );
});

test('vertical kavling, monthly report, and receipt history export builders align accurately', () => {
  const summaries = computeAllKavlingSummaries(INITIAL_KAVLINGS, INITIAL_PAYMENTS);
  const vRows = buildVerticalKavlingRows(summaries);

  // Header rows: NO. KAVLING, NAMA PEMILIK, WHATSAPP
  assert.equal(vRows[0][0], 'NO. KAVLING');
  assert.equal(vRows[0][1], 'KAVLING NO. 1');
  assert.equal(vRows[1][0], 'NAMA PEMILIK');
  assert.equal(vRows[1][1], 'BANGUN ARDIANTO - GND');
  // DP row is index 3, Cicilan Ke-1 is index 4
  assert.equal(vRows[3][0], 'DP Awal');
  assert.equal(vRows[4][0], 'Cicilan Ke-1');
  // All columns match label + 14 kavlings
  assert.equal(vRows[0].length, 15);
  // Total Terbayar row sums to exact grand total 376.500.000
  const totalPaidRow = vRows.find((r) => r[0] === 'Total Terbayar (Rp)')!;
  const grandTotal = totalPaidRow.slice(1).reduce<number>((sum, v) => sum + Number(v), 0);
  assert.equal(grandTotal, 376_500_000);

  const monthly = computeMonthlyFinancialReport(INITIAL_PAYMENTS);
  const mRows = buildMonthlyReportRows(monthly);
  assert.equal(mRows[mRows.length - 1][0], 'TOTAL');
  assert.equal(mRows[mRows.length - 1][4], 376_500_000);

  const hRows = buildReceiptHistoryRows(INITIAL_PAYMENTS);
  assert.equal(hRows[hRows.length - 1][0], 'TOTAL');
  assert.equal(hRows[hRows.length - 1][7], 376_500_000);
});

test('buildSelectedDashboardBlocks returns strictly the checked Ringkasan sections', () => {
  const summaries = computeAllKavlingSummaries(INITIAL_KAVLINGS, INITIAL_PAYMENTS);
  const monthly = computeMonthlyFinancialReport(INITIAL_PAYMENTS);
  const discipline = computePaymentDisciplineReport(summaries, INITIAL_PAYMENTS);
  const metrics = computeDashboardMetrics(summaries, INITIAL_PAYMENTS, '2026-11');
  const novPayments = INITIAL_PAYMENTS.filter((p) => p.monthKey === '2026-11');

  const payload = {
    selectedMonthLabel: 'November 2026',
    selectedYearLabel: 'Semua Tahun',
    availableKavlingCount: summaries.filter((s) => s.derivedStatus === 'nonaktif').length,
    metrics,
    currentMonthRow: monthly.find((r) => r.monthKey === '2026-11') ?? null,
    currentMonthPayments: novPayments,
    mostDisciplined: discipline.mostDisciplined,
    needsAttention: discipline.needsAttention,
    referenceMonthLabel: discipline.referenceMonthLabel,
    monthlyReportRows: monthly,
    recentPayments: INITIAL_PAYMENTS.slice(0, 5),
  };

  // Selecting only 2 sections excludes all other 6
  const subset = buildSelectedDashboardBlocks(payload, ['penerimaanBulanIni', 'sudahBayarBulanIni']);
  assert.deepEqual(
    subset.map((b) => b.key),
    ['penerimaanBulanIni', 'sudahBayarBulanIni'],
  );
  assert.equal(subset[1].rows[subset[1].rows.length - 1][0], 'TOTAL');
  assert.equal(subset[1].rows[subset[1].rows.length - 1][5], metrics.currentMonthTotal);

  // Selecting none returns empty
  assert.equal(buildSelectedDashboardBlocks(payload, []).length, 0);

  // Selecting all returns all 8 sections
  assert.equal(
    buildSelectedDashboardBlocks(payload, ALL_DASHBOARD_EXPORT_KEYS).length,
    8,
  );
});


