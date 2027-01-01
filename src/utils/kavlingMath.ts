import type {
  DashboardMetrics,
  KavlingDisciplineItem,
  KavlingOwner,
  KavlingStatus,
  KavlingSummary,
  MonthlyReportRow,
  OrgSettings,
  PaymentDisciplineReport,
  PaymentReceipt,
  PaymentType,
} from '../types/kavling';

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTHS_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const BASIC_WORDS = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
];

function terbilangCore(n: number): string {
  const num = Math.floor(Math.abs(n));
  if (num === 0) return '';
  if (num < 12) return BASIC_WORDS[num];
  if (num < 20) return `${terbilangCore(num - 10)} Belas`;
  if (num < 100) {
    const tens = Math.floor(num / 10);
    const rem = num % 10;
    return `${terbilangCore(tens)} Puluh${rem > 0 ? ` ${terbilangCore(rem)}` : ''}`;
  }
  if (num < 200) {
    const rem = num - 100;
    return `Seratus${rem > 0 ? ` ${terbilangCore(rem)}` : ''}`;
  }
  if (num < 1000) {
    const hundreds = Math.floor(num / 100);
    const rem = num % 100;
    return `${terbilangCore(hundreds)} Ratus${rem > 0 ? ` ${terbilangCore(rem)}` : ''}`;
  }
  if (num < 2000) {
    const rem = num - 1000;
    return `Seribu${rem > 0 ? ` ${terbilangCore(rem)}` : ''}`;
  }
  if (num < 1_000_000) {
    const thousands = Math.floor(num / 1000);
    const rem = num % 1000;
    return `${terbilangCore(thousands)} Ribu${rem > 0 ? ` ${terbilangCore(rem)}` : ''}`;
  }
  if (num < 1_000_000_000) {
    const millions = Math.floor(num / 1_000_000);
    const rem = num % 1_000_000;
    return `${terbilangCore(millions)} Juta${rem > 0 ? ` ${terbilangCore(rem)}` : ''}`;
  }
  if (num < 1_000_000_000_000) {
    const billions = Math.floor(num / 1_000_000_000);
    const rem = num % 1_000_000_000;
    return `${terbilangCore(billions)} Miliar${rem > 0 ? ` ${terbilangCore(rem)}` : ''}`;
  }
  const trillions = Math.floor(num / 1_000_000_000_000);
  const rem = num % 1_000_000_000_000;
  return `${terbilangCore(trillions)} Triliun${rem > 0 ? ` ${terbilangCore(rem)}` : ''}`;
}

export function toTerbilangRupiah(amount: number): string {
  const clean = Math.round(Number.isFinite(amount) ? Math.max(0, amount) : 0);
  if (clean === 0) return '# Nol Rupiah #';
  const words = terbilangCore(clean).replace(/\s+/g, ' ').trim();
  return `# ${words} Rupiah #`;
}

export function formatRupiah(amount: number): string {
  const clean = Math.round(Number.isFinite(amount) ? amount : 0);
  const sign = clean < 0 ? '-' : '';
  const abs = Math.abs(clean);
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}Rp ${formatted}`;
}

export function formatRupiahNumber(amount: number): string {
  const clean = Math.round(Number.isFinite(amount) ? Math.abs(amount) : 0);
  return clean.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseIsoDateParts(isoDate: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return { year: 2026, month: 12, day: 17 };
  }
  return {
    year: Number(match[1]),
    month: Math.min(12, Math.max(1, Number(match[2]))),
    day: Math.min(31, Math.max(1, Number(match[3]))),
  };
}

export function toRomanMonth(month1To12: number): string {
  const idx = Math.min(12, Math.max(1, Math.floor(month1To12))) - 1;
  return ROMAN_MONTHS[idx];
}

export function formatIndonesianDate(isoDate: string): string {
  const { year, month, day } = parseIsoDateParts(isoDate);
  return `${day} ${MONTHS_ID[month - 1]} ${year}`;
}

export function formatShortDate(isoDate: string): string {
  const { year, month, day } = parseIsoDateParts(isoDate);
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return `${dd}/${mm}/${year}`;
}

export function formatPeriodShort(isoDate: string): string {
  const { year, month } = parseIsoDateParts(isoDate);
  return `${MONTHS_SHORT_ID[month - 1]}/${year}`;
}

export function formatMonthKeyLabel(monthKey: string): { short: string; full: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return { short: monthKey, full: monthKey };
  const year = Number(match[1]);
  const monthIdx = Math.min(12, Math.max(1, Number(match[2]))) - 1;
  return {
    short: `${MONTHS_SHORT_ID[monthIdx]} ${year}`,
    full: `${MONTHS_ID[monthIdx]} ${year}`,
  };
}

export function getMonthKeyFromDate(isoDate: string): string {
  const { year, month } = parseIsoDateParts(isoDate);
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatKavlingNoLabel(kavlingNumber: number): string {
  return `KAVLING NO. ${Math.max(1, Math.floor(kavlingNumber))}`;
}

export function formatKavlingNoPadded(kavlingNumber: number): string {
  return String(Math.max(1, Math.floor(kavlingNumber))).padStart(2, '0');
}

function sanitizeFilenameSegment(value: string): string {
  return value
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim();
}

/**
 * Generates receipt PDF filename following the exact institutional format:
 * NAMA PEMILIK-NO KAVLING_Bulan cicilan_Cicilan ke berapa_Jumlah cicilan.pdf
 */
export function buildReceiptPdfFilename(
  receipt: Pick<
    PaymentReceipt,
    | 'ownerName'
    | 'kavlingNo'
    | 'kavlingNumber'
    | 'monthKey'
    | 'date'
    | 'paymentType'
    | 'installmentNumber'
    | 'amount'
  >,
): string {
  const safeOwner = sanitizeFilenameSegment(receipt.ownerName || 'PEMILIK');
  const rawKavNo = receipt.kavlingNo || formatKavlingNoLabel(receipt.kavlingNumber);
  const safeKavNo = sanitizeFilenameSegment(rawKavNo);
  const monthKey = receipt.monthKey || getMonthKeyFromDate(receipt.date);
  const safeMonth = sanitizeFilenameSegment(formatMonthKeyLabel(monthKey).full);
  const safeCycle =
    receipt.paymentType === 'DP'
      ? 'DP Awal'
      : `Cicilan ke-${Math.max(1, Math.floor(receipt.installmentNumber))}`;
  const safeAmount = sanitizeFilenameSegment(formatRupiah(Math.max(0, Math.round(receipt.amount || 0))));

  return `${safeOwner}-${safeKavNo}_${safeMonth}_${safeCycle}_${safeAmount}.pdf`;
}

export function generateReceiptNumber(
  installmentNumber: number,
  isoDate: string,
  paymentType: PaymentType = 'ANGSURAN',
): string {
  const { year, month } = parseIsoDateParts(isoDate);
  const roman = toRomanMonth(month);
  if (paymentType === 'DP') {
    return `NO. YRJM/KAV/DP/${roman}/${year}`;
  }
  return `NO. YRJM/KAV/${Math.max(1, Math.floor(installmentNumber))}/${roman}/${year}`;
}

export function generatePaymentDescription(
  installmentNumber: number,
  paymentType: PaymentType,
  objectDescription: string,
  kavlingNumber: number,
): string {
  const cleanDesc = objectDescription.trim().replace(/\.+$/, '');
  const prefix = paymentType === 'DP' ? 'Uang Muka (DP)' : `Angsuran Ke-${Math.max(1, Math.floor(installmentNumber))}`;
  const padded = formatKavlingNoPadded(kavlingNumber);
  return `${prefix} - ${cleanDesc}. (No Kavling - ${padded})`;
}

export function computeKavlingSummary(
  kavling: KavlingOwner,
  allPayments: PaymentReceipt[],
): KavlingSummary {
  const ownerPayments = allPayments.filter((p) => p.kavlingId === kavling.id);
  const dpPayments = ownerPayments.filter((p) => p.paymentType === 'DP');
  const installmentPayments = ownerPayments
    .filter((p) => p.paymentType === 'ANGSURAN')
    .sort((a, b) => a.installmentNumber - b.installmentNumber || a.date.localeCompare(b.date));

  const dpPayment = dpPayments.length > 0 ? dpPayments[0] : null;
  const dpPaid = dpPayments.length > 0
    ? dpPayments.reduce((sum, p) => sum + p.amount, 0)
    : Math.max(0, kavling.dpAmount);

  const totalInstallmentsPaid = installmentPayments.reduce((sum, p) => sum + p.amount, 0);
  const totalPaid = dpPaid + totalInstallmentsPaid;
  const remainingBalance = Math.max(0, kavling.totalPrice - totalPaid);
  const progressPercent =
    kavling.totalPrice > 0 ? Math.min(100, Math.round((totalPaid / kavling.totalPrice) * 100)) : 0;

  const installmentCount = installmentPayments.length;
  const highestInstallmentNumber = installmentPayments.reduce(
    (max, p) => Math.max(max, p.installmentNumber),
    0,
  );
  const nextInstallmentNumber = Math.max(installmentCount, highestInstallmentNumber) + 1;

  const installmentsByNumber: Record<number, PaymentReceipt> = {};
  for (const p of installmentPayments) {
    installmentsByNumber[p.installmentNumber] = p;
  }

  const allDates = ownerPayments.map((p) => p.date).sort();
  const lastPaymentDate = allDates.length > 0 ? allDates[allDates.length - 1] : kavling.dpDate || null;

  let derivedStatus: KavlingStatus = kavling.status;
  if (kavling.status !== 'nonaktif') {
    derivedStatus = kavling.totalPrice > 0 && remainingBalance === 0 ? 'lunas' : 'aktif';
  }

  return {
    kavling,
    dpPaid,
    dpPayment,
    installmentPayments,
    installmentCount,
    highestInstallmentNumber,
    nextInstallmentNumber,
    totalInstallmentsPaid,
    totalPaid,
    remainingBalance,
    progressPercent,
    derivedStatus,
    lastPaymentDate,
    installmentsByNumber,
  };
}

export function computeAllKavlingSummaries(
  kavlings: KavlingOwner[],
  payments: PaymentReceipt[],
): KavlingSummary[] {
  return [...kavlings]
    .sort((a, b) => a.kavlingNumber - b.kavlingNumber || a.ownerName.localeCompare(b.ownerName))
    .map((k) => computeKavlingSummary(k, payments));
}

export function getMaxInstallmentColumns(summaries: KavlingSummary[], minCols = 12): number {
  const highest = summaries.reduce((max, s) => Math.max(max, s.highestInstallmentNumber), 0);
  return Math.max(minCols, highest);
}

export function computeMonthlyFinancialReport(payments: PaymentReceipt[]): MonthlyReportRow[] {
  const byMonth = new Map<string, MonthlyReportRow>();

  for (const p of payments) {
    const key = p.monthKey || getMonthKeyFromDate(p.date);
    let row = byMonth.get(key);
    if (!row) {
      const labels = formatMonthKeyLabel(key);
      row = {
        monthKey: key,
        label: labels.short,
        fullLabel: labels.full,
        dpTotal: 0,
        installmentTotal: 0,
        grandTotal: 0,
        transactionCount: 0,
        dpCount: 0,
        installmentCount: 0,
      };
      byMonth.set(key, row);
    }

    if (p.paymentType === 'DP') {
      row.dpTotal += p.amount;
      row.dpCount += 1;
    } else {
      row.installmentTotal += p.amount;
      row.installmentCount += 1;
    }
    row.grandTotal += p.amount;
    row.transactionCount += 1;
  }

  return Array.from(byMonth.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
}

export function computeDashboardMetrics(
  summaries: KavlingSummary[],
  payments: PaymentReceipt[],
  selectedMonthKey: string,
): DashboardMetrics {
  const totalCollected = summaries.reduce((sum, s) => sum + s.totalPaid, 0);
  const totalContractValue = summaries.reduce((sum, s) => sum + s.kavling.totalPrice, 0);
  const totalRemaining = summaries.reduce((sum, s) => sum + s.remainingBalance, 0);
  const collectionRate =
    totalContractValue > 0 ? Math.min(100, Math.round((totalCollected / totalContractValue) * 1000) / 10) : 0;

  const monthPayments = payments.filter((p) => (p.monthKey || getMonthKeyFromDate(p.date)) === selectedMonthKey);
  const currentMonthTotal = monthPayments.reduce((sum, p) => sum + p.amount, 0);
  const currentMonthCount = monthPayments.length;

  const paidOffKavlingCount = summaries.filter((s) => s.derivedStatus === 'lunas').length;
  const activeKavlingCount = summaries.filter((s) => s.derivedStatus === 'aktif').length;

  return {
    totalCollected,
    totalContractValue,
    totalRemaining,
    collectionRate,
    currentMonthTotal,
    currentMonthCount,
    activeKavlingCount,
    paidOffKavlingCount,
    totalKavlingCount: summaries.length,
    totalReceiptsCount: payments.length,
  };
}

export const LESS_DISCIPLINED_MAX_TOTAL = 45_000_000;

function monthKeyToIndex(monthKey: string): number {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return 0;
  return Number(match[1]) * 12 + (Number(match[2]) - 1);
}

/**
 * Evaluates monthly installment discipline across active kavling owners:
 * - Penyicil Tertertib: owners with highest monthly payment consistency (rutin bayar per bulan).
 * - Kurang Tertib (1-3 orang): active owners who do NOT pay routinely every month AND totalPaid < 45jt.
 */
export function computePaymentDisciplineReport(
  summaries: KavlingSummary[],
  payments: PaymentReceipt[],
  options?: {
    maxMostDisciplined?: number;
    maxNeedsAttention?: number;
    maxTotalForNeedsAttention?: number;
  },
): PaymentDisciplineReport {
  const maxMostDisciplined = options?.maxMostDisciplined ?? 3;
  const maxNeedsAttention = options?.maxNeedsAttention ?? 3;
  const thresholdAmount = options?.maxTotalForNeedsAttention ?? LESS_DISCIPLINED_MAX_TOTAL;

  // Determine the latest active collection month (>= 2 payments across ledger, or latest month overall)
  const monthCounts = new Map<string, number>();
  for (const p of payments) {
    const mk = p.monthKey || getMonthKeyFromDate(p.date);
    monthCounts.set(mk, (monthCounts.get(mk) || 0) + 1);
  }
  const sortedMonths = Array.from(monthCounts.keys()).sort();
  const activeMonths = sortedMonths.filter((mk) => (monthCounts.get(mk) || 0) >= 2);
  const referenceMonthKey =
    activeMonths[activeMonths.length - 1] || sortedMonths[sortedMonths.length - 1] || '2026-11';
  const referenceMonthIdx = monthKeyToIndex(referenceMonthKey);

  const items: KavlingDisciplineItem[] = [];

  for (const summary of summaries) {
    if (summary.derivedStatus === 'nonaktif') continue;

    const ownerPayments = payments.filter((p) => p.kavlingId === summary.kavling.id);
    const distinctMonths = new Set<string>();
    for (const p of ownerPayments) {
      distinctMonths.add(p.monthKey || getMonthKeyFromDate(p.date));
    }

    if (distinctMonths.size === 0) {
      if (summary.kavling.dpDate) {
        distinctMonths.add(getMonthKeyFromDate(summary.kavling.dpDate));
      } else {
        continue;
      }
    }

    const ownerSortedMonths = Array.from(distinctMonths).sort();
    const startMonthKey = ownerSortedMonths[0];
    const ownerLastMonthKey = ownerSortedMonths[ownerSortedMonths.length - 1];

    const startIdx = monthKeyToIndex(startMonthKey);
    const ownerLastIdx = monthKeyToIndex(ownerLastMonthKey);
    const endIdx =
      summary.derivedStatus === 'lunas'
        ? ownerLastIdx
        : Math.max(referenceMonthIdx, ownerLastIdx);
    const endMonthKey = endIdx === ownerLastIdx ? ownerLastMonthKey : referenceMonthKey;

    const expectedMonths = Math.max(1, endIdx - startIdx + 1);
    const paidMonthsCount = Array.from(distinctMonths).filter((mk) => {
      const idx = monthKeyToIndex(mk);
      return idx >= startIdx && idx <= endIdx;
    }).length;
    const missedMonthsCount = Math.max(0, expectedMonths - paidMonthsCount);
    const routineRate = Math.min(100, Math.round((paidMonthsCount / expectedMonths) * 100));

    items.push({
      summary,
      startMonthKey,
      endMonthKey,
      expectedMonths,
      paidMonthsCount,
      missedMonthsCount,
      routineRate,
      totalPaid: summary.totalPaid,
    });
  }

  // Penyicil Tertertib: highest routineRate, then longest paidMonthsCount, then highest totalPaid
  const mostDisciplined = [...items]
    .sort(
      (a, b) =>
        b.routineRate - a.routineRate ||
        b.paidMonthsCount - a.paidMonthsCount ||
        b.totalPaid - a.totalPaid,
    )
    .slice(0, maxMostDisciplined);

  // Kurang Tertib (1-3 orang): active (belum lunas), tidak rutin (missedMonthsCount > 0), totalPaid < 45jt
  const needsAttention = items
    .filter(
      (item) =>
        item.summary.derivedStatus === 'aktif' &&
        item.missedMonthsCount > 0 &&
        item.totalPaid < thresholdAmount,
    )
    .sort(
      (a, b) =>
        a.routineRate - b.routineRate ||
        b.missedMonthsCount - a.missedMonthsCount ||
        a.totalPaid - b.totalPaid,
    )
    .slice(0, maxNeedsAttention);

  return {
    referenceMonthKey,
    referenceMonthLabel: formatMonthKeyLabel(referenceMonthKey).short,
    thresholdAmount,
    mostDisciplined,
    needsAttention,
  };
}

export function normalizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export function buildWhatsAppMessage(
  receipt: PaymentReceipt,
  summary: KavlingSummary | undefined,
  orgSettings: OrgSettings,
): string {
  const totalPaid = summary ? summary.totalPaid : receipt.amount;
  const remaining = summary ? summary.remainingBalance : 0;
  const paymentLabel =
    receipt.paymentType === 'DP' ? 'Uang Muka (DP)' : `Angsuran Ke-${receipt.installmentNumber}`;

  const template = orgSettings.whatsappTemplate?.trim();
  if (template) {
    return template
      .replace(/\{yayasan\}/g, orgSettings.organizationName)
      .replace(/\{sub_yayasan\}/g, orgSettings.subOrganizationName)
      .replace(/\{no_kwitansi\}/g, receipt.receiptNumber)
      .replace(/\{nama\}/g, receipt.ownerName)
      .replace(/\{no_kavling\}/g, receipt.kavlingNo)
      .replace(/\{jenis_bayar\}/g, paymentLabel)
      .replace(/\{nominal\}/g, formatRupiah(receipt.amount))
      .replace(/\{terbilang\}/g, receipt.terbilang)
      .replace(/\{tanggal\}/g, formatIndonesianDate(receipt.date))
      .replace(/\{total_dibayar\}/g, formatRupiah(totalPaid))
      .replace(/\{sisa_kewajiban\}/g, formatRupiah(remaining))
      .replace(/\{penerima\}/g, receipt.receiverName)
      .replace(/\{jabatan\}/g, receipt.receiverTitle);
  }

  return [
    `*NOTA PEMBAYARAN KAVLING*`,
    `${orgSettings.organizationName}`,
    `${orgSettings.subOrganizationName}`,
    ``,
    `Assalamu'alaikum Wr. Wb. Bapak/Ibu *${receipt.ownerName}*,`,
    `Terima kasih, pembayaran kavling Anda telah kami terima dan tercatat dengan rincian berikut:`,
    ``,
    `No. Kwitansi : ${receipt.receiptNumber}`,
    `Tanggal      : ${formatIndonesianDate(receipt.date)}`,
    `No. Kavling  : ${receipt.kavlingNo}`,
    `Pembayaran   : ${paymentLabel}`,
    `Nominal      : *${formatRupiah(receipt.amount)}*`,
    `Terbilang    : ${receipt.terbilang}`,
    ``,
    `Total Terbayar : ${formatRupiah(totalPaid)}`,
    `Sisa Kewajiban : ${formatRupiah(remaining)}`,
    ``,
    `Diterima oleh: ${receipt.receiverName} (${receipt.receiverTitle})`,
    `Wassalamu'alaikum Wr. Wb.`,
  ].join('\n');
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  if (normalized) {
    return `https://wa.me/${normalized}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function createSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}_${Date.now()}_${randomPart}`;
}
