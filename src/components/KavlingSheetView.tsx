import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  LayoutList,
  Plus,
  Receipt,
  Search,
  Table2,
} from 'lucide-react';
import type { KavlingOwner, KavlingSummary, PaymentReceipt } from '../types/kavling';
import {
  formatMonthKeyLabel,
  formatRupiah,
  formatShortDate,
  getMaxInstallmentColumns,
} from '../utils/kavlingMath';
import { exportVerticalKavlingCsv } from '../utils/csvExport';
import { exportVerticalKavlingExcel } from '../utils/excelExport';
import { exportVerticalKavlingPdf } from '../utils/pdfReportExport';
import {
  RollingNumber,
  SPRING_GENTLE,
  SPRING_SNAPPY,
  staggerFastContainerVariants,
  staggerItemVariants,
} from './MotionPrimitives';

interface KavlingSheetViewProps {
  summaries: KavlingSummary[];
  onAddKavling: () => void;
  onEditKavling: (kavling: KavlingOwner) => void;
  onCreateReceiptForKavling: (kavlingId: string) => void;
  onEditPaymentCell: (payment: PaymentReceipt, kavling: KavlingOwner) => void;
}

const CARD_PASTELS = ['#F5C7CA', '#FAD8B8', '#DCD7FC', '#C9F2DE'];

export function KavlingSheetView({
  summaries,
  onAddKavling,
  onEditKavling,
  onCreateReceiptForKavling,
  onEditPaymentCell,
}: KavlingSheetViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'aktif' | 'lunas'>('all');
  const [mobileMode, setMobileMode] = useState<'sheet' | 'cards'>('sheet');

  const filteredSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries.filter((s) => {
      if (statusFilter !== 'all' && s.derivedStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        s.kavling.ownerName.toLowerCase().includes(q) ||
        s.kavling.kavlingNo.toLowerCase().includes(q) ||
        s.kavling.phone.toLowerCase().includes(q)
      );
    });
  }, [summaries, search, statusFilter]);

  const maxRows = useMemo(() => getMaxInstallmentColumns(summaries, 12), [summaries]);
  const installmentIndices = useMemo(
    () => Array.from({ length: maxRows }, (_, i) => i + 1),
    [maxRows],
  );

  const totals = useMemo(() => {
    return filteredSummaries.reduce(
      (acc, s) => {
        acc.price += s.kavling.totalPrice;
        acc.dp += s.dpPaid;
        acc.paid += s.totalPaid;
        acc.remaining += s.remainingBalance;
        return acc;
      },
      { price: 0, dp: 0, paid: 0, remaining: 0 },
    );
  }, [filteredSummaries]);

  return (
    <div className="space-y-5">
      {/* Toolbar & Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#6B6661] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="kavling-search" className="sr-only">
            Cari nama pemilik atau nomor kavling
          </label>
          <input
            id="kavling-search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama pemilik, no. kavling, atau WhatsApp..."
            className="w-full h-11 pl-10 pr-4 text-sm bg-[#F5EFEA] rounded-full text-[#141416] placeholder:text-[#7A746E] focus:outline-none focus:ring-2 focus:ring-[#141416]/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Shared Element Sliding Status Filter Pills */}
          <div className="flex items-center gap-1 p-1 bg-[#F5EFEA] rounded-full">
            {(
              [
                { id: 'all', label: `Semua (${summaries.length})` },
                {
                  id: 'aktif',
                  label: `Aktif (${summaries.filter((s) => s.derivedStatus === 'aktif').length})`,
                },
                {
                  id: 'lunas',
                  label: `Lunas (${summaries.filter((s) => s.derivedStatus === 'lunas').length})`,
                },
              ] as const
            ).map((tab) => {
              const isActive = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`relative px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
                    isActive ? 'text-white' : 'text-[#5E5852] hover:text-[#141416]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="kavling-status-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 bg-[#141416] rounded-full"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_SNAPPY}
            onClick={() => exportVerticalKavlingCsv(filteredSummaries)}
            className="h-10 px-3.5 text-xs font-semibold text-[#141416] bg-[#F5EFEA] hover:bg-[#EAE1D8] rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_SNAPPY}
            onClick={() => exportVerticalKavlingExcel(filteredSummaries)}
            className="h-10 px-3.5 text-xs font-semibold text-[#141416] bg-[#C9F2DE] hover:bg-[#B4EBD0] rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_SNAPPY}
            onClick={() => exportVerticalKavlingPdf(filteredSummaries)}
            className="h-10 px-3.5 text-xs font-semibold text-[#141416] bg-[#F5C7CA] hover:bg-[#EEB2B6] rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            Export PDF
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_SNAPPY}
            onClick={onAddKavling}
            className="h-10 px-4 text-xs font-semibold text-white bg-[#141416] hover:bg-black rounded-full transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Kavling
          </motion.button>

          {/* Mobile view switch with Shared Element Pill */}
          <div className="flex sm:hidden items-center gap-1 p-1 bg-[#F5EFEA] rounded-full">
            {(
              [
                { id: 'sheet', label: 'Tampilan tabel vertikal', icon: Table2 },
                { id: 'cards', label: 'Tampilan kartu ringkas', icon: LayoutList },
              ] as const
            ).map((mode) => {
              const Icon = mode.icon;
              const isActive = mobileMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setMobileMode(mode.id)}
                  aria-label={mode.label}
                  className={`relative p-1.5 rounded-full transition-colors ${
                    isActive ? 'text-white' : 'text-[#6B6661]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="kavling-mobile-mode-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 bg-[#141416] rounded-full"
                    />
                  )}
                  <Icon className="w-4 h-4 relative z-10" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredSummaries.length === 0 ? (
        <div className="bg-[#FAF7F4] rounded-[24px] p-10 text-center">
          <p className="text-sm font-semibold text-[#141416]">Tidak ada data kavling ditemukan</p>
          <p className="text-xs text-[#6B6661] mt-1">
            Ubah kata kunci pencarian atau tambahkan pemilik kavling baru.
          </p>
          <button
            type="button"
            onClick={onAddKavling}
            className="mt-4 h-10 px-5 text-xs font-semibold text-white bg-[#141416] hover:bg-black rounded-full transition-colors"
          >
            + Tambah Pemilik Kavling
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Compact Pastel Cards (Stagger + Layout) */}
          {mobileMode === 'cards' && (
            <motion.div
              variants={staggerFastContainerVariants}
              initial="hidden"
              animate="visible"
              className="sm:hidden space-y-3"
            >
              <AnimatePresence initial={false}>
                {filteredSummaries.map((s, idx) => (
                  <motion.div
                    key={s.kavling.id}
                    layout
                    variants={staggerItemVariants}
                    exit={{ opacity: 0, scale: 0.96 }}
                    style={{ backgroundColor: CARD_PASTELS[idx % CARD_PASTELS.length] }}
                    className="rounded-[22px] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block bg-white rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[#141416]">
                          {s.kavling.kavlingNo} ·{' '}
                          {s.derivedStatus === 'lunas'
                            ? 'Lunas'
                            : s.derivedStatus === 'nonaktif'
                              ? 'Tersedia'
                              : `${s.installmentCount}x`}
                        </span>
                        <h3 className="text-sm font-bold text-[#141416] mt-2">
                          {s.kavling.ownerName}
                        </h3>
                        {s.kavling.phone && (
                          <p className="text-xs text-[#3D3536] mt-0.5 tabular-nums">{s.kavling.phone}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onEditKavling(s.kavling)}
                        aria-label={`Edit data ${s.kavling.ownerName}`}
                        className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-[#141416]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#141416]/10 text-xs">
                      <div>
                        <span className="text-[#453F3A]">Terbayar ({s.progressPercent}%)</span>
                        <p className="font-bold text-[#141416] tabular-nums mt-0.5">
                          {formatRupiah(s.totalPaid)}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-[#453F3A]">Sisa Kewajiban</span>
                        <p className="font-bold text-[#141416] tabular-nums mt-0.5">
                          {formatRupiah(s.remainingBalance)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onCreateReceiptForKavling(s.kavling.id)}
                        className="flex-1 h-10 text-xs font-semibold text-white bg-[#141416] hover:bg-black rounded-full transition-colors"
                      >
                        Buat Kwitansi Ke-{s.nextInstallmentNumber}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileMode('sheet')}
                        className="h-10 px-3.5 text-xs font-semibold text-[#141416] bg-white rounded-full"
                      >
                        Sheet
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          )}

          {/* Vertical Spreadsheet Matrix (Owners as Columns, Installments Flowing Downwards) */}
          <div
            className={`${
              mobileMode === 'cards' ? 'hidden sm:block' : 'block'
            } bg-white border border-[#ECE4DC] rounded-[24px] overflow-hidden`}
          >
            <div className="px-5 py-3 bg-[#FAF7F4] border-b border-[#ECE4DC] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E5852]">
              <span>
                Sheet vertikal <strong className="text-[#141416]">{filteredSummaries.length}</strong> kavling · DP &amp; Angsuran Ke-1 s/d Ke-{maxRows} ke bawah (klik sel untuk koreksi manual)
              </span>
              <span className="font-semibold text-[#141416] tabular-nums">
                Total Terbayar:{' '}
                <RollingNumber value={totals.paid} formatter={formatRupiah} duration={0.4} rollOnMount={false} />
              </span>
            </div>

            <div className="overflow-auto max-h-[68vh] ledger-scroll">
              <table className="w-max min-w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F5EFEA] border-b border-[#E6DDD5]">
                    {/* Sticky Corner Cell */}
                    <th className="sticky top-0 left-0 z-30 bg-[#F5EFEA] py-3 px-4 border-r border-[#E6DDD5] min-w-[106px] align-bottom">
                      <div className="text-[11px] font-semibold text-[#5E5852] uppercase tracking-wider">
                        Tahap
                      </div>
                      <div className="text-[10px] font-normal text-[#7A746E] mt-0.5">
                        DP &amp; Ke-1..{maxRows}
                      </div>
                    </th>

                    {/* Owner Columns */}
                    {filteredSummaries.map((s) => (
                      <th
                        key={s.kavling.id}
                        className="sticky top-0 z-20 bg-[#F5EFEA] py-3 px-3 border-r border-[#E6DDD5] min-w-[164px] max-w-[180px] align-top"
                      >
                        <div className="flex items-center justify-between gap-1.5 mb-1.5">
                          <span className="inline-block px-2 py-0.5 rounded-full bg-white text-[10px] font-bold text-[#141416] whitespace-nowrap">
                            NO. {s.kavling.kavlingNumber}
                          </span>

                          <div className="inline-flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onCreateReceiptForKavling(s.kavling.id)}
                              aria-label={`Buat kwitansi untuk ${s.kavling.ownerName}`}
                              title={`Buat Kwitansi Ke-${s.nextInstallmentNumber}`}
                              className="w-6 h-6 rounded-full bg-[#C9F2DE] hover:bg-[#B2E9CE] inline-flex items-center justify-center text-[#141416] transition-colors"
                            >
                              <Receipt className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditKavling(s.kavling)}
                              aria-label={`Edit manual pemilik ${s.kavling.ownerName}`}
                              title="Edit Manual Pemilik"
                              className="w-6 h-6 rounded-full bg-white hover:bg-[#E7DDD4] inline-flex items-center justify-center text-[#141416] transition-colors"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div
                          className="text-xs font-bold text-[#141416] leading-snug line-clamp-2 min-h-[32px]"
                          title={s.kavling.ownerName}
                        >
                          {s.kavling.ownerName}
                        </div>

                        <div className="mt-2 flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-white overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                s.derivedStatus === 'lunas' ? 'bg-[#1F6F4A]' : 'bg-[#141416]'
                              }`}
                              style={{ width: `${Math.min(100, s.progressPercent)}%` }}
                            />
                          </div>
                          <span
                            className={`text-[10px] font-semibold tabular-nums whitespace-nowrap ${
                              s.derivedStatus === 'lunas'
                                ? 'text-[#156C47]'
                                : s.derivedStatus === 'nonaktif'
                                  ? 'text-[#7A746E]'
                                  : 'text-[#5E5852]'
                            }`}
                          >
                            {s.derivedStatus === 'nonaktif' ? 'Kosong' : `${s.progressPercent}%`}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#F0E9E2] text-xs">
                  {/* DP Awal Row */}
                  <tr className="bg-[#FAF7F4]/70 hover:bg-[#F5EFEA]/60 transition-colors">
                    <td className="sticky left-0 z-10 bg-[#FAF7F4] py-2.5 px-4 border-r border-[#E6DDD5] font-semibold text-[#141416] whitespace-nowrap">
                      DP Awal
                    </td>
                    {filteredSummaries.map((s) => (
                      <td
                        key={s.kavling.id}
                        className="py-1.5 px-2 border-r border-[#F0E9E2] align-middle"
                      >
                        {s.dpPayment ? (
                          <button
                            type="button"
                            onClick={() => onEditPaymentCell(s.dpPayment!, s.kavling)}
                            aria-label={`Edit DP Awal ${s.kavling.ownerName}`}
                            title={`Klik untuk koreksi manual DP (${s.dpPayment.receiptNumber})`}
                            className="w-full text-left px-2.5 py-1.5 rounded-[10px] hover:bg-white transition-colors"
                          >
                            <div className="font-semibold tabular-nums text-[#141416]">
                              {formatRupiah(s.dpPaid)}
                            </div>
                            <div className="text-[10px] text-[#6B6661] tabular-nums mt-0.5">
                              {formatMonthKeyLabel(s.dpPayment.monthKey).short} · {formatShortDate(s.dpPayment.date).slice(0, 5)}
                            </div>
                          </button>
                        ) : s.dpPaid > 0 ? (
                          <div className="px-2.5 py-1.5">
                            <div className="font-medium tabular-nums text-[#141416]">
                              {formatRupiah(s.dpPaid)}
                            </div>
                            <div className="text-[10px] text-[#8E8780]">
                              {s.kavling.dpDate ? formatShortDate(s.kavling.dpDate) : 'Tercatat'}
                            </div>
                          </div>
                        ) : (
                          <div className="px-2.5 py-1.5 text-center text-[#CFC7BF] select-none">—</div>
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* Vertical Installment Rows Ke-1 .. Ke-N */}
                  <AnimatePresence initial={false}>
                    {installmentIndices.map((num) => (
                      <motion.tr
                        key={num}
                        layout="position"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={SPRING_GENTLE}
                        className="group hover:bg-[#FCF9F6] transition-colors"
                      >
                        <td className="sticky left-0 z-10 bg-white group-hover:bg-[#FCF9F6] py-2 px-4 border-r border-[#ECE4DC] font-medium text-[#5E5852] whitespace-nowrap">
                          Ke-{num}
                        </td>

                        {filteredSummaries.map((s) => {
                          const payment = s.installmentsByNumber[num];
                          const isNextSlot =
                            num === s.nextInstallmentNumber &&
                            s.derivedStatus !== 'lunas' &&
                            s.derivedStatus !== 'nonaktif';

                          if (payment) {
                            return (
                              <td
                                key={s.kavling.id}
                                className="py-1.5 px-2 border-r border-[#F0E9E2] align-middle"
                              >
                                <button
                                  type="button"
                                  onClick={() => onEditPaymentCell(payment, s.kavling)}
                                  aria-label={`Edit angsuran ke-${num} ${s.kavling.ownerName}`}
                                  title={`Klik untuk edit manual / cetak (${payment.receiptNumber})`}
                                  className="w-full text-left px-2.5 py-1.5 rounded-[10px] hover:bg-[#F5EFEA] transition-colors"
                                >
                                  <div className="font-medium tabular-nums text-[#141416]">
                                    {formatRupiah(payment.amount)}
                                  </div>
                                  <div className="text-[10px] text-[#6B6661] tabular-nums mt-0.5">
                                    {formatMonthKeyLabel(payment.monthKey).short} · {formatShortDate(payment.date).slice(0, 5)}
                                  </div>
                                </button>
                              </td>
                            );
                          }

                          if (isNextSlot) {
                            return (
                              <td
                                key={s.kavling.id}
                                className="py-1.5 px-2 border-r border-[#F0E9E2] text-center align-middle"
                              >
                                <button
                                  type="button"
                                  onClick={() => onCreateReceiptForKavling(s.kavling.id)}
                                  aria-label={`Input angsuran ke-${num} ${s.kavling.ownerName}`}
                                  className="w-full px-3 py-1.5 text-[11px] font-semibold text-[#141416] bg-[#C9F2DE] hover:bg-[#B2E9CE] rounded-full transition-colors whitespace-nowrap"
                                >
                                  + Bayar Ke-{num}
                                </button>
                              </td>
                            );
                          }

                          return (
                            <td
                              key={s.kavling.id}
                              className="py-2 px-2 border-r border-[#F0E9E2] text-center text-[#CFC7BF] select-none"
                            >
                              —
                            </td>
                          );
                        })}
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>

                {/* Bottom Summary Rows */}
                <tfoot>
                  <tr className="bg-[#F5EFEA] border-t-2 border-[#E6DDD5] text-xs font-bold text-[#141416]">
                    <td className="sticky left-0 z-10 bg-[#F5EFEA] py-2.5 px-4 border-r border-[#E6DDD5] whitespace-nowrap">
                      TOTAL
                    </td>
                    {filteredSummaries.map((s) => (
                      <td
                        key={s.kavling.id}
                        className="py-2.5 px-3 border-r border-[#E6DDD5] tabular-nums whitespace-nowrap"
                      >
                        {formatRupiah(s.totalPaid)}
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-[#FAF7F4] border-t border-[#E6DDD5] text-[11px] text-[#5E5852]">
                    <td className="sticky left-0 z-10 bg-[#FAF7F4] py-2 px-4 border-r border-[#E6DDD5] font-semibold whitespace-nowrap">
                      Sisa
                    </td>
                    {filteredSummaries.map((s) => (
                      <td
                        key={s.kavling.id}
                        className="py-2 px-3 border-r border-[#E6DDD5] tabular-nums whitespace-nowrap"
                      >
                        {s.derivedStatus === 'nonaktif' ? '—' : formatRupiah(s.remainingBalance)}
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-[#FAF7F4] border-t border-[#ECE4DC] text-[11px] text-[#7A746E]">
                    <td className="sticky left-0 z-10 bg-[#FAF7F4] py-2 px-4 border-r border-[#E6DDD5] font-medium whitespace-nowrap">
                      Harga
                    </td>
                    {filteredSummaries.map((s) => (
                      <td
                        key={s.kavling.id}
                        className="py-2 px-3 border-r border-[#E6DDD5] tabular-nums whitespace-nowrap"
                      >
                        {s.kavling.totalPrice > 0 ? formatRupiah(s.kavling.totalPrice) : '—'}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
