import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Home,
  MessageCircle,
  Printer,
  Wallet,
} from 'lucide-react';
import type { KavlingSummary, OrgSettings, PaymentReceipt } from '../types/kavling';
import {
  computeDashboardMetrics,
  computeMonthlyFinancialReport,
  computePaymentDisciplineReport,
  formatMonthKeyLabel,
  formatRupiah,
  formatShortDate,
  getMonthKeyFromDate,
} from '../utils/kavlingMath';
import { exportDashboardCsv } from '../utils/csvExport';
import { exportDashboardExcel } from '../utils/excelExport';
import { exportDashboardPdf } from '../utils/pdfReportExport';
import {
  ALL_DASHBOARD_EXPORT_KEYS,
  type DashboardExportFormat,
  type DashboardExportPayload,
  type DashboardExportSectionKey,
} from '../utils/dashboardExport';
import { DashboardExportDialog } from './DashboardExportDialog';
import {
  RollingNumber,
  SPRING_GENTLE,
  SPRING_SNAPPY,
  staggerContainerVariants,
  staggerFastContainerVariants,
  staggerItemVariants,
} from './MotionPrimitives';

interface DashboardViewProps {
  summaries: KavlingSummary[];
  payments: PaymentReceipt[];
  orgSettings: OrgSettings;
  onCreateReceipt: (kavlingId?: string) => void;
  onSelectReceiptForAction: (receipt: PaymentReceipt) => void;
  onSendWhatsApp: (receipt: PaymentReceipt) => void;
  onDownloadPdf: (receipt: PaymentReceipt) => void;
}

const AVATAR_TONES = ['#FFFFFF', '#F5EFEA', '#FAF1E4'];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function DashboardView({
  summaries,
  payments,
  onCreateReceipt,
  onSelectReceiptForAction,
  onSendWhatsApp,
  onDownloadPdf,
}: DashboardViewProps) {
  const monthlyReport = useMemo(() => computeMonthlyFinancialReport(payments), [payments]);

  const availableMonths = useMemo(() => {
    const keys = monthlyReport.map((r) => r.monthKey);
    if (!keys.includes('2026-12')) keys.push('2026-12');
    return [...new Set(keys)].sort().reverse();
  }, [monthlyReport]);

  const [selectedMonth, setSelectedMonth] = useState<string>(availableMonths[0] || '2026-12');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<DashboardExportFormat>('pdf');
  const [selectedExportKeys, setSelectedExportKeys] = useState<DashboardExportSectionKey[]>(
    ALL_DASHBOARD_EXPORT_KEYS,
  );

  const availableYears = useMemo(() => {
    const years = new Set(monthlyReport.map((r) => r.monthKey.slice(0, 4)));
    return Array.from(years).sort().reverse();
  }, [monthlyReport]);

  const filteredMonthlyReport = useMemo(() => {
    if (selectedYear === 'ALL') return monthlyReport;
    return monthlyReport.filter((r) => r.monthKey.startsWith(selectedYear));
  }, [monthlyReport, selectedYear]);

  const metrics = useMemo(
    () => computeDashboardMetrics(summaries, payments, selectedMonth),
    [summaries, payments, selectedMonth],
  );

  const selectedMonthLabel = formatMonthKeyLabel(selectedMonth).full;

  const selectedMonthRow = useMemo(
    () => monthlyReport.find((r) => r.monthKey === selectedMonth) || null,
    [monthlyReport, selectedMonth],
  );

  const currentMonthPayments = useMemo(() => {
    return payments
      .filter((p) => (p.monthKey || getMonthKeyFromDate(p.date)) === selectedMonth)
      .sort((a, b) => b.date.localeCompare(a.date) || b.installmentNumber - a.installmentNumber);
  }, [payments, selectedMonth]);

  const currentMonthUniqueOwners = useMemo(() => {
    return new Set(currentMonthPayments.map((p) => p.kavlingId)).size;
  }, [currentMonthPayments]);

  const availableKavlingCount = useMemo(
    () => summaries.filter((s) => s.derivedStatus === 'nonaktif').length,
    [summaries],
  );

  const activeOwnerSummaries = useMemo(
    () => summaries.filter((s) => s.derivedStatus !== 'nonaktif'),
    [summaries],
  );

  const disciplineReport = useMemo(
    () => computePaymentDisciplineReport(summaries, payments),
    [summaries, payments],
  );

  const recentPayments = useMemo(() => {
    return [...payments]
      .sort((a, b) => b.date.localeCompare(a.date) || b.installmentNumber - a.installmentNumber)
      .slice(0, 5);
  }, [payments]);

  const handleOpenExportDialog = (format: DashboardExportFormat) => {
    setExportFormat(format);
    setExportDialogOpen(true);
  };

  const handleToggleExportKey = (key: DashboardExportSectionKey) => {
    setSelectedExportKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleConfirmExport = () => {
    if (selectedExportKeys.length === 0) return;
    const payload: DashboardExportPayload = {
      selectedMonthLabel,
      selectedYearLabel: selectedYear === 'ALL' ? 'Semua Tahun' : selectedYear,
      availableKavlingCount,
      metrics,
      currentMonthRow: selectedMonthRow,
      currentMonthPayments,
      mostDisciplined: disciplineReport.mostDisciplined,
      needsAttention: disciplineReport.needsAttention,
      referenceMonthLabel: disciplineReport.referenceMonthLabel,
      monthlyReportRows: filteredMonthlyReport,
      recentPayments,
    };

    if (exportFormat === 'csv') {
      exportDashboardCsv(payload, selectedExportKeys);
    } else if (exportFormat === 'excel') {
      exportDashboardExcel(payload, selectedExportKeys);
    } else {
      exportDashboardPdf(payload, selectedExportKeys);
    }
    setExportDialogOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Section Subtitle & Period Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-[#141416]">Ringkasan Keuangan</h2>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="dashboard-month-select">
            Pilih Periode Bulan
          </label>
          <select
            id="dashboard-month-select"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="h-9 px-3.5 text-xs font-medium bg-[#F5EFEA] hover:bg-[#EDE4DC] rounded-full text-[#141416] focus:outline-none cursor-pointer transition-colors"
          >
            {availableMonths.map((mk) => (
              <option key={mk} value={mk}>
                {formatMonthKeyLabel(mk).full}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => handleOpenExportDialog('csv')}
            className="h-9 px-3.5 text-xs font-medium text-[#141416] bg-[#F5EFEA] hover:bg-[#EDE4DC] rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV
          </button>

          <button
            type="button"
            onClick={() => handleOpenExportDialog('excel')}
            className="h-9 px-3.5 text-xs font-semibold text-[#141416] bg-[#C9F2DE] hover:bg-[#B4EBD0] rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Unduh Excel
          </button>

          <button
            type="button"
            onClick={() => handleOpenExportDialog('pdf')}
            className="h-9 px-3.5 text-xs font-semibold text-[#141416] bg-[#F5C7CA] hover:bg-[#EEB2B6] rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            Unduh PDF
          </button>
        </div>
      </div>

      {/* Priority KPI Hierarchy:
          Row 1 -> (1) Penerimaan Bulan Ini & (2) Daftar Pemilik Sudah Bayar Bulan Ini
          Row 2 -> (3) Akumulasi Kas & Unit Kavling (Sisa Kewajiban dihapus) */}
      <motion.div
        variants={staggerContainerVariants}
        initial="hidden"
        animate="visible"
        className="space-y-4"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* PRIORITAS 1: Warm Peach (#FAD8B8) — Penerimaan Bulan Ini */}
          <motion.div
            variants={staggerItemVariants}
            whileHover={{ y: -3 }}
            transition={SPRING_SNAPPY}
            className="lg:col-span-6 relative overflow-hidden bg-[#FAD8B8] ring-2 ring-[#E5AD77]/75 shadow-[0_16px_36px_-20px_rgba(194,116,42,0.5)] rounded-[28px] p-6 sm:p-7 flex flex-col justify-between min-h-[212px]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-11 h-11 rounded-full bg-white shadow-sm flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5 text-[#141416]" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#7A4B1E]">
                    Penerimaan Bulan Ini
                  </p>
                  <p className="text-[15px] sm:text-base font-bold text-[#141416] truncate leading-tight mt-0.5">
                    {selectedMonthLabel}
                  </p>
                </div>
              </div>
              <span className="bg-white rounded-full px-3 py-1 text-xs font-bold text-[#141416] tabular-nums whitespace-nowrap shrink-0 shadow-sm">
                <RollingNumber
                  value={metrics.currentMonthCount}
                  formatter={(v) => `${Math.round(v)} trx`}
                  duration={0.4}
                />
              </span>
            </div>

            <div className="mt-6">
              <p className="text-[32px] sm:text-[42px] font-extrabold tracking-tight leading-none text-[#141416] tabular-nums">
                <RollingNumber
                  value={metrics.currentMonthTotal}
                  formatter={formatRupiah}
                  duration={0.45}
                />
              </p>

              <div className="mt-4 pt-3.5 border-t border-[#141416]/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4A3520] tabular-nums">
                  {selectedMonthRow && selectedMonthRow.dpTotal > 0 ? (
                    <>
                      <span>
                        DP <strong className="text-[#141416]">{formatRupiah(selectedMonthRow.dpTotal)}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Angsuran{' '}
                        <strong className="text-[#141416]">
                          {formatRupiah(selectedMonthRow.installmentTotal)}
                        </strong>
                      </span>
                    </>
                  ) : (
                    <span>
                      {selectedMonthRow && selectedMonthRow.installmentTotal > 0
                        ? `Angsuran bulan terpilih (${selectedMonthLabel})`
                        : `Belum ada transaksi pada ${selectedMonthLabel}`}
                    </span>
                  )}
                </div>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => onCreateReceipt()}
                  className="h-9 px-4 text-xs font-semibold text-white bg-[#141416] hover:bg-black rounded-full transition-colors whitespace-nowrap shrink-0 shadow-sm"
                >
                  + Catat Kwitansi
                </motion.button>
              </div>
            </div>
          </motion.div>

          {/* PRIORITAS 2: Sudah Bayar Bulan Ini — Daftar Nama Pemilik */}
          <motion.div
            variants={staggerItemVariants}
            transition={SPRING_SNAPPY}
            className="lg:col-span-6 bg-[#FAF7F4] ring-1 ring-[#E5DDD5] shadow-[0_14px_30px_-22px_rgba(20,20,22,0.22)] rounded-[28px] p-5 sm:p-6 flex flex-col min-h-[212px]"
          >
            <div className="flex items-start justify-between gap-3 mb-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-full bg-[#C9F2DE] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-[#141416]" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#2B4337]">
                    Sudah Bayar Bulan Ini
                  </p>
                  <p className="text-[15px] font-bold text-[#141416] truncate leading-tight mt-0.5">
                    {selectedMonthLabel}
                  </p>
                </div>
              </div>
              <span className="bg-white rounded-full px-3 py-1 text-xs font-bold text-[#141416] tabular-nums whitespace-nowrap shrink-0">
                {currentMonthUniqueOwners} pemilik
              </span>
            </div>

            {currentMonthPayments.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center bg-white rounded-[18px] px-4 py-6 text-center">
                <p className="text-xs font-medium text-[#6B6661]">
                  Belum ada pemilik yang tercatat membayar pada {selectedMonthLabel}.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[156px] overflow-y-auto pr-1 ledger-scroll">
                {currentMonthPayments.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectReceiptForAction(p)}
                    className="w-full text-left bg-white hover:bg-[#FCFBF9] border border-transparent hover:border-[#E6DDD5] rounded-[16px] px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        style={{ backgroundColor: AVATAR_TONES[idx % AVATAR_TONES.length] }}
                        className="w-7 h-7 rounded-full border border-[#E8E0D8] text-[10px] font-bold text-[#141416] flex items-center justify-center shrink-0"
                      >
                        {getInitials(p.ownerName)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-[13px] font-semibold text-[#141416] truncate">
                          {p.ownerName}
                        </p>
                        <p className="text-[11px] text-[#6B6661] tabular-nums truncate">
                          No. {p.kavlingNumber} ·{' '}
                          {p.paymentType === 'DP' ? 'DP Awal' : `Ke-${p.installmentNumber}`} ·{' '}
                          {formatShortDate(p.date)}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#141416] bg-[#C9F2DE]/70 px-2.5 py-1 rounded-full tabular-nums whitespace-nowrap shrink-0">
                      {formatRupiah(p.amount)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        </div>

        {/* Row 2 (Supporting): Akumulasi Kas & Unit Kavling */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Card 3a: Blush Rose (#F5C7CA) — Akumulasi Kas / Total Penerimaan */}
          <motion.div
            variants={staggerItemVariants}
            whileHover={{ y: -2 }}
            transition={SPRING_SNAPPY}
            className="bg-[#F5C7CA] rounded-[22px] p-5 flex flex-col justify-between min-h-[126px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4 text-[#141416]" />
                </span>
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#723A3E] block leading-none">
                    Akumulasi Kas
                  </span>
                  <span className="text-xs font-semibold text-[#141416] truncate block mt-0.5">
                    Total Penerimaan
                  </span>
                </div>
              </div>
              <span className="bg-white rounded-full px-2.5 py-1 text-[11px] font-bold text-[#141416] tabular-nums shrink-0">
                <RollingNumber
                  value={metrics.collectionRate}
                  formatter={(v) => `${(Math.round(v * 10) / 10).toFixed(1)}%`}
                />
              </span>
            </div>

            <div className="mt-3.5">
              <p className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-[#141416] tabular-nums whitespace-nowrap leading-none">
                <RollingNumber value={metrics.totalCollected} formatter={formatRupiah} />
              </p>
              <div className="mt-2.5 h-1.5 w-full bg-white/70 rounded-full overflow-hidden">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: Math.min(1, Math.max(0, metrics.collectionRate / 100)) }}
                  transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                  style={{ transformOrigin: '0% 50%' }}
                  className="h-full w-full bg-[#141416] rounded-full"
                />
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-[11px] text-[#4A2E31] tabular-nums truncate">
                  Target <strong className="text-[#141416]">{formatRupiah(metrics.totalContractValue)}</strong>
                </p>
                <div className="flex -space-x-1.5 shrink-0">
                  {activeOwnerSummaries.slice(0, 3).map((s, idx) => (
                    <span
                      key={s.kavling.id}
                      style={{ backgroundColor: AVATAR_TONES[idx % AVATAR_TONES.length] }}
                      className="w-5 h-5 rounded-full border-2 border-[#F5C7CA] flex items-center justify-center text-[8px] font-bold text-[#141416]"
                    >
                      {getInitials(s.kavling.ownerName)}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>

          {/* Card 3b: Soft Mint (#C9F2DE) — Status Unit Kavling */}
          <motion.div
            variants={staggerItemVariants}
            whileHover={{ y: -2 }}
            transition={SPRING_SNAPPY}
            className="bg-[#C9F2DE] rounded-[22px] p-5 flex flex-col justify-between min-h-[126px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0">
                  <Home className="w-4 h-4 text-[#141416]" />
                </span>
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#2B4337] block leading-none">
                    Inventaris Lahan
                  </span>
                  <span className="text-xs font-semibold text-[#141416] truncate block mt-0.5">
                    Unit Kavling
                  </span>
                </div>
              </div>
              <span className="bg-white rounded-full px-2.5 py-1 text-[11px] font-bold text-[#141416] tabular-nums shrink-0">
                {metrics.paidOffKavlingCount} Lunas
              </span>
            </div>

            <div className="mt-3.5">
              <p className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-[#141416] tabular-nums whitespace-nowrap leading-none">
                <RollingNumber
                  value={metrics.totalKavlingCount}
                  formatter={(v) => `${Math.round(v)} Unit Kavling`}
                  duration={0.45}
                />
              </p>
              <p className="mt-2.5 text-[11px] text-[#2B4337] tabular-nums truncate">
                {metrics.activeKavlingCount} Aktif
                {availableKavlingCount > 0 ? ` · ${availableKavlingCount} Tersedia` : ''} ·{' '}
                <RollingNumber
                  value={metrics.totalReceiptsCount}
                  formatter={(v) => `${Math.round(v)} Kwitansi`}
                  duration={0.45}
                />
              </p>
            </div>
          </motion.div>
        </div>
      </motion.div>

      {/* Monitoring Kedisiplinan Pembayaran: Penyicil Tertertib vs Kurang Tertib (< Rp 45 jt) */}
      <section aria-label="Kedisiplinan Cicilan Bulanan" className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Penyicil Tertertib */}
        <div className="bg-[#FAF7F4] rounded-[24px] p-5 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-full bg-[#C9F2DE] flex items-center justify-center shrink-0">
                <Award className="w-4 h-4 text-[#141416]" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-[#141416] leading-snug">
                  Penyicil Tertertib
                </h2>
                <p className="text-[11px] text-[#6B6661] mt-0.5 leading-snug">
                  Rutin bayar per bulan s/d {disciplineReport.referenceMonthLabel}
                </p>
              </div>
            </div>
            <span className="bg-white rounded-full px-2.5 py-1 text-[11px] font-semibold text-[#141416] tabular-nums whitespace-nowrap shrink-0">
              Top {disciplineReport.mostDisciplined.length}
            </span>
          </div>

          <motion.div
            variants={staggerFastContainerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-2"
          >
            {disciplineReport.mostDisciplined.map((item, idx) => (
              <motion.button
                key={item.summary.kavling.id}
                layout
                variants={staggerItemVariants}
                whileHover={{ x: 3 }}
                whileTap={{ scale: 0.985 }}
                transition={SPRING_SNAPPY}
                type="button"
                onClick={() => onCreateReceipt(item.summary.kavling.id)}
                className="w-full text-left bg-white hover:bg-[#FCFBF9] border border-transparent hover:border-[#E6DDD5] rounded-[18px] px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-[#C9F2DE] text-xs font-bold text-[#141416] flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs sm:text-[13px] font-semibold text-[#141416] truncate">
                        {item.summary.kavling.ownerName}
                      </span>
                      <span className="text-[10px] font-medium text-[#6B6661] shrink-0">
                        · No. {item.summary.kavling.kavlingNumber}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6B6661] mt-0.5 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="whitespace-nowrap">
                        {item.paidMonthsCount}/{item.expectedMonths} bln rutin
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[#141416] whitespace-nowrap">
                        {formatRupiah(item.totalPaid)}
                      </span>
                    </p>
                  </div>
                </div>

                <span className="bg-[#C9F2DE] text-[#141416] rounded-full px-2.5 py-1 text-xs font-bold tabular-nums shrink-0">
                  {item.routineRate}%
                </span>
              </motion.button>
            ))}
          </motion.div>
        </div>

        {/* Kurang Tertib (1-3 orang, tidak rutin & total < 45jt) */}
        <div className="bg-[#FAF7F4] rounded-[24px] p-5 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-full bg-[#F5C7CA] flex items-center justify-center shrink-0">
                <AlertCircle className="w-4 h-4 text-[#141416]" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-[#141416] leading-snug">
                  Kurang Tertib
                </h2>
                <p className="text-[11px] text-[#6B6661] mt-0.5 leading-snug">
                  Tidak rutin per bulan &amp; total &lt; Rp 45 jt
                </p>
              </div>
            </div>
            <span className="bg-white rounded-full px-2.5 py-1 text-[11px] font-semibold text-[#141416] tabular-nums whitespace-nowrap shrink-0">
              {disciplineReport.needsAttention.length} Orang
            </span>
          </div>

          {disciplineReport.needsAttention.length === 0 ? (
            <div className="bg-white rounded-[18px] px-4 py-6 text-center text-xs text-[#6B6661]">
              Seluruh penyicil aktif dengan total di bawah Rp 45 jt membayar rutin tiap bulan.
            </div>
          ) : (
            <motion.div
              variants={staggerFastContainerVariants}
              initial="hidden"
              animate="visible"
              className="space-y-2"
            >
              {disciplineReport.needsAttention.map((item, idx) => (
                <motion.button
                  key={item.summary.kavling.id}
                  layout
                  variants={staggerItemVariants}
                  whileHover={{ x: 3 }}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING_SNAPPY}
                  type="button"
                  onClick={() => onCreateReceipt(item.summary.kavling.id)}
                  className="w-full text-left bg-white hover:bg-[#FCFBF9] border border-transparent hover:border-[#E6DDD5] rounded-[18px] px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-[#F5C7CA] text-xs font-bold text-[#141416] flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs sm:text-[13px] font-semibold text-[#141416] truncate">
                          {item.summary.kavling.ownerName}
                        </span>
                        <span className="text-[10px] font-medium text-[#6B6661] shrink-0">
                          · No. {item.summary.kavling.kavlingNumber}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6B6661] mt-0.5 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className="whitespace-nowrap">
                          {item.paidMonthsCount}/{item.expectedMonths} bln ({item.missedMonthsCount}{' '}
                          kosong)
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#141416] whitespace-nowrap">
                          {formatRupiah(item.totalPaid)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <span className="bg-[#F5C7CA] text-[#141416] rounded-full px-2.5 py-1 text-xs font-bold tabular-nums shrink-0">
                    {item.routineRate}%
                  </span>
                </motion.button>
              ))}
            </motion.div>
          )}
        </div>
      </section>

      {/* Lower 2-Column Analytical & Recent Activity Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Monthly Financial Report Table */}
        <section className="xl:col-span-7 bg-[#FAF7F4] rounded-[24px] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-[15px] font-semibold text-[#141416]">Laporan Keuangan Bulanan</h2>
              <p className="text-xs text-[#6B6661] mt-0.5">
                Klik bulan untuk menyaring ringkasan penerimaan di atas
              </p>
            </div>

            {/* Shared Element Sliding Pill for Year Filter */}
            <div className="flex items-center gap-1 p-1 bg-white rounded-full">
              {['ALL', ...availableYears].map((yr) => {
                const isActive = selectedYear === yr;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(yr)}
                    className={`relative px-3 py-1 text-xs font-medium rounded-full transition-colors ${
                      isActive ? 'text-white' : 'text-[#6B6661] hover:text-[#141416]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="dashboard-year-pill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 bg-[#141416] rounded-full"
                      />
                    )}
                    <span className="relative z-10">{yr === 'ALL' ? 'Semua' : yr}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-[18px] overflow-hidden">
            <div className="overflow-x-auto max-h-[340px] overflow-y-auto ledger-scroll">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-[#F5EFEA] text-[11px] font-semibold text-[#5E5852]">
                  <tr>
                    <th className="py-2.5 px-4">Periode</th>
                    <th className="py-2.5 px-3 text-right">Trx</th>
                    <th className="py-2.5 px-3 text-right">DP Awal</th>
                    <th className="py-2.5 px-3 text-right">Angsuran</th>
                    <th className="py-2.5 px-4 text-right">Total Masuk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2ECE6] text-xs">
                  <AnimatePresence initial={false}>
                    {[...filteredMonthlyReport].reverse().map((row) => {
                      const isSelected = row.monthKey === selectedMonth;
                      return (
                        <motion.tr
                          key={row.monthKey}
                          layout="position"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={SPRING_GENTLE}
                          onClick={() => setSelectedMonth(row.monthKey)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#F5EFEA]/90' : 'hover:bg-[#FAF7F4]'
                          }`}
                        >
                          <td className="py-2.5 px-4 font-semibold text-[#141416] whitespace-nowrap">
                            {row.fullLabel}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#6B6661]">
                            {row.transactionCount}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#6B6661] whitespace-nowrap">
                            {row.dpTotal > 0 ? formatRupiah(row.dpTotal) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#141416] whitespace-nowrap">
                            {formatRupiah(row.installmentTotal)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-semibold tabular-nums text-[#141416] whitespace-nowrap">
                            {formatRupiah(row.grandTotal)}
                          </td>
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Recent Payments List */}
        <section className="xl:col-span-5 bg-[#FAF7F4] rounded-[24px] p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-[#141416]">Kwitansi Terbaru</h2>
              <p className="text-xs text-[#6B6661] mt-0.5 truncate">
                Cetak, unduh PDF, atau kirim WhatsApp
              </p>
            </div>
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_SNAPPY}
              onClick={() => onCreateReceipt()}
              className="h-9 px-3.5 text-xs font-semibold text-white bg-[#141416] hover:bg-black rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              + Kwitansi
            </motion.button>
          </div>

          <motion.div
            variants={staggerFastContainerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-2"
          >
            {recentPayments.map((p) => (
              <motion.div
                key={p.id}
                layout="position"
                variants={staggerItemVariants}
                className="bg-white rounded-[18px] px-3.5 py-3 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs sm:text-[13px] font-semibold text-[#141416] truncate">
                      {p.ownerName}
                    </span>
                    <span className="text-[10px] text-[#6B6661] shrink-0">
                      · No. {p.kavlingNumber}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6B6661] mt-0.5 tabular-nums truncate">
                    {formatShortDate(p.date)} ·{' '}
                    {p.paymentType === 'DP' ? 'DP Awal' : `Ke-${p.installmentNumber}`} ·{' '}
                    <span className="font-semibold text-[#141416]">{formatRupiah(p.amount)}</span>
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectReceiptForAction(p)}
                    aria-label={`Lihat kwitansi ${p.receiptNumber}`}
                    title="Lihat & Cetak"
                    className="w-8 h-8 rounded-full bg-[#F5EFEA] hover:bg-[#E9DFD6] flex items-center justify-center text-[#141416] transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownloadPdf(p)}
                    aria-label={`Unduh PDF ${p.receiptNumber}`}
                    title="Unduh PDF"
                    className="w-8 h-8 rounded-full bg-[#F5EFEA] hover:bg-[#E9DFD6] flex items-center justify-center text-[#141416] transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendWhatsApp(p)}
                    aria-label={`Kirim WhatsApp ${p.receiptNumber}`}
                    title="Kirim WhatsApp"
                    className="w-8 h-8 rounded-full bg-[#C9F2DE] hover:bg-[#B2E9CE] flex items-center justify-center text-[#141416] transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </section>
      </div>

      <DashboardExportDialog
        open={exportDialogOpen}
        format={exportFormat}
        selectedKeys={selectedExportKeys}
        selectedMonthLabel={selectedMonthLabel}
        onChangeFormat={setExportFormat}
        onToggleKey={handleToggleExportKey}
        onSelectAll={() => setSelectedExportKeys(ALL_DASHBOARD_EXPORT_KEYS)}
        onClearAll={() => setSelectedExportKeys([])}
        onClose={() => setExportDialogOpen(false)}
        onConfirm={handleConfirmExport}
      />
    </div>
  );
}
